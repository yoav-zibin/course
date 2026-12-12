"""Continuously ingest new messages with a restartable UID cursor per folder."""
import hashlib
import imaplib
import json
import re
import ssl
import time
from email import policy
from email.parser import BytesParser
from email.utils import getaddresses

import approval_mail
import feedback_queue as queue
import reporter_mail
import review


def digest_targets(state, anchor, text):
    # A reply to an older multi-report email can refer to a numbered section.
    for path in sorted((state / "reporter-digests").glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True):
        record = json.loads(path.read_text())
        events = record.get("events", [])
        if len(events) < 2 or events[0]["id"] != anchor:
            continue
        selected = {event["id"] for i, event in enumerate(events, 1)
                    if event["id"] in text or re.search(rf"\b(?:report\s*#?|#){i}\b", text, re.I)}
        if selected:
            return sorted(selected)
    return [anchor]


def message_jobs(state, config, api, raw):
    message = BytesParser(policy=policy.default).parsebytes(raw)
    subject = re.sub(r"^(?:re:\s*)+", "", str(message.get("Subject", "")), flags=re.I).strip()
    sender = [addr.casefold() for _, addr in getaddresses(message.get_all("From", []))]
    parent = str(message.get("Message-ID", "")).strip()
    if not re.fullmatch(r"<[^<>\s@]+@[^<>\s@]+>", parent) or sender in ([reporter_mail.SENDER], [approval_mail.REPORT_LOGIN]):
        return []
    fingerprint = hashlib.sha256(parent.encode()).hexdigest()
    if match := re.fullmatch(re.escape(approval_mail.PREFIX) + r"([0-9a-f]{24})", subject):
        path = state / "owner-approval-mail" / ("digest-" + match[1] + ".json")
        if not path.is_file() or len(raw) >= 524288:
            return []
        record = json.loads(path.read_text())
        if record["scope"] != review.authorization_scope(config):
            return []
        signed = approval_mail.signed_owner_reply(raw, subject)
        if not signed:
            return []
        pending = approval_mail.questions(state, config)
        return [(q["report_id"], "owner:" + fingerprint + ":" + q["report_id"], "owner_reply",
                 {"text": signed["text"], "question": q, "row": index, "rows": len(record["rows"]), "parent": parent})
                for index, q in enumerate(record["rows"], 1) if pending.get(q["report_id"]) == q]
    match = re.fullmatch(r"BuildPlay report ([a-f0-9]{32})", subject, re.I)
    if not match or len(sender) != 1:
        return []
    part = message.get_body(preferencelist=("plain", "html"))
    if part is None:
        return []
    try:
        body = str(part.get_content())[:24000]
    except (LookupError, UnicodeError):
        body = (part.get_payload(decode=True) or b"").decode("utf-8", "replace")[:24000]
    unquoted = re.split(r"(?im)^\s*(?:>|On .+wrote:\s*$|-----Original Message-----)", body, maxsplit=1)[0]
    jobs = []
    for identifier in digest_targets(state, match[1].lower(), unquoted):
        try:
            row = api.get(identifier)
        except RuntimeError as exc:
            if str(exc).endswith("HTTP 404"):
                continue
            raise
        address = review.correspondence_address(state, config, row)
        ledger = state / "reporter-mail" / (identifier + ".json")
        if ledger.exists() and json.loads(ledger.read_text()).get("reply-" + fingerprint, {}).get("provider_id"):
            continue
        if address and sender == [address.casefold()]:
            jobs.append((identifier, "reply:" + fingerprint + ":" + identifier, "reply",
                         {"text": body, "parent": parent, "anchor": match[1].lower()}))
    return jobs


def watch_folder(state, config, attribute, name):
    settings = json.loads((state / "mailbox.json").read_text())
    api = review.BugAPI(config)
    with imaplib.IMAP4_SSL(settings["host"], ssl_context=ssl.create_default_context(), timeout=20) as mail:
        mail.login(settings["username"], settings["password"])
        status, folders = mail.list()
        if status != "OK":
            raise RuntimeError("Cannot discover mailbox folders")
        folder = next((line.partition(b") ")[2].partition(b" ")[2] for line in folders
                       if isinstance(line, bytes) and attribute in line.partition(b") ")[0].lower().lstrip(b"(").split()), None)
        if folder is None:
            if name == "Spam":
                time.sleep(300)
                return
            folder = b"INBOX"
        if mail.select(folder, readonly=True)[0] != "OK":
            raise RuntimeError("Cannot open report mailbox folder")
        validity = mail.response("UIDVALIDITY")[1][0].decode()
        initial_end = int(mail.response("UIDNEXT")[1][0]) - 1
        with queue.database(state) as db:
            saved = queue.cursor(db, name)
            if saved is None:
                legacy = state / "decline-inbox.json"
                saved = json.loads(legacy.read_text())["folders"].get(name) if legacy.exists() else None
            # On first-ever installation begin at activation. On validity reset
            # search the replacement folder; Message-ID deduplicates replay.
            after = initial_end if saved is None else saved["uid"] if saved["validity"] == validity else 0
            queue.checkpoint(db, name, {"uid": after, "validity": validity})
        while True:
            # STATUS returns UIDNEXT even if all messages were read or archived.
            status, values = mail.status(folder, "(UIDNEXT UIDVALIDITY)")
            if status != "OK" or not values:
                raise RuntimeError("Mailbox status failed")
            value = values[0]
            if re.search(rb"UIDVALIDITY (\d+)", value)[1].decode() != validity:
                return
            end = int(re.search(rb"UIDNEXT (\d+)", value)[1]) - 1
            if after < end:
                status, found = mail.uid("search", None, "UID", f"{after+1}:{end}", "SUBJECT", '"BuildPlay"')
                if status != "OK":
                    raise RuntimeError("Mailbox search failed")
                for uid in found[0].split():
                    status, parts = mail.uid("fetch", uid, "(BODY.PEEK[]<0.524288>)")
                    if status != "OK":
                        raise RuntimeError("Mailbox fetch failed")
                    raw = next((p[1] for p in parts if isinstance(p, tuple)), None)
                    jobs = message_jobs(state, config, api, raw) if raw else []
                    with queue.database(state) as db:
                        for identifier, event, source, data in jobs:
                            queue.enqueue(db, identifier, event, source, data)
                        queue.checkpoint(db, name, {"uid": int(uid), "validity": validity})
                with queue.database(state) as db:
                    queue.checkpoint(db, name, {"uid": end, "validity": validity})
                after = end
            time.sleep(3 if name == "All Mail" else 45)
