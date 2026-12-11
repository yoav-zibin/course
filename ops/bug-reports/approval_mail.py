"""Private owner approval digests. Only the owner's authenticated Gmail Sent folder supplies decisions."""
import argparse
import fcntl
import hashlib
import html
import json
import os
import re
import secrets
import tempfile
import time
from email import policy
from email.parser import BytesParser
from email.utils import getaddresses
from pathlib import Path

import report_inbox
import reporter_mail
import review

OWNER = "yoav.zibin@gmail.com"
PREFIX = "BuildPlay approval decisions "


def questions(state, config):
    auth = review.authorizations(state, config)
    result = {**auth["student_experience_concerns"], **auth.get("email_questions", {})}
    if auth["pending"]:
        result[auth["pending"]["report_id"]] = auth["pending"]
    return result


def send_once(path, record, config):
    if record.get("provider_id"):
        return
    if time.time() - record["created"] >= 23 * 3600:
        raise RuntimeError("Reconcile the unconfirmed delivery in the mailbox before retrying")
    record["provider_id"] = reporter_mail.rate_limited_delivery(config, record["payload"], path.stem)
    review.save_json(path, record)


def digest(directory, state, config, api):
    pending = questions(state, config)
    for path in directory.glob("digest-*.json"):
        previous = json.loads(path.read_text())
        if previous["scope"] != review.authorization_scope(config):
            continue
        send_once(path, previous, config)
        for q in previous["rows"]:
            if pending.get(q["report_id"]) == q:
                pending.pop(q["report_id"])
    rows = []
    for q in pending.values():
        report = api.get(q["report_id"])
        if (report["status"] != "handled" and not review.decision_covers_question(config, report, q)
                and review.reporter_identity(report) == (True, q["reporter_user_id"])):
            rows.append((q, report))
    for start in range(0, len(rows), 15):
        batch = rows[start:start + 15]
        token = secrets.token_hex(12)
        subject = PREFIX + token
        instructions = "Reply with your decisions by row, for example “approve 1, decline 2”. Omitted rows stay pending."
        lines = []
        table = []
        attachments = []
        for number, (q, report) in enumerate(batch, 1):
            user = report.get("user") or {}
            methods = user.get("linked_account_kinds") if user.get("is_guest") is False else []
            fields = [str(number), q["summary"], q["reporter_name"], ", ".join(methods or []) or "None recorded", q["report_id"]]
            if report.get("screenshot"):
                _, images = reporter_mail.submission_content({**report, "user": user}, "", "")
                for image in images:
                    image["filename"] = f"row-{number}-" + image["filename"]
                    attachments.append(image)
            lines.append(" | ".join(fields))
            table.append("<tr>" + "".join("<td>" + html.escape(value) + "</td>" for value in fields) + "</tr>")
        headings = ["Row", "Decision requested", "Reporter", "Linked sign-in methods", "Report ID"]
        payload = {"from": f"BuildPlay <{reporter_mail.SENDER}>", "to": [OWNER], "reply_to": reporter_mail.SENDER,
                   "subject": subject, "text": instructions + "\n\n" + " | ".join(headings) + "\n" + "\n".join(lines),
                   "html": "<p>" + instructions + "</p><table><tr>" + "".join("<th>" + h + "</th>" for h in headings)
                           + "</tr>" + "".join(table) + "</table>", "attachments": attachments}
        record = {"scope": review.authorization_scope(config), "created": time.time(), "rows": [q for q, _ in batch],
                  "payload": payload, "replies": {}}
        path = directory / ("digest-" + token + ".json")
        review.save_json(path, record)
        send_once(path, record, config)
    return {"new_rows": len(rows)}


def select_sent(mail):
    status, folders = mail.list()
    if status == "OK":
        for row in folders:
            if not isinstance(row, bytes):
                continue
            flags, _, rest = row.partition(b") ")
            if b"\\sent" in flags.lower().lstrip(b"(").split():
                if mail.select(rest.partition(b" ")[2], readonly=True)[0] == "OK":
                    return
    raise RuntimeError("Cannot verify the owner's Gmail Sent folder")


def owner_reply(message, subject):
    def addresses(key):
        return [a.lower() for _, a in getaddresses(message.get_all(key, []))]

    if (addresses("From") != [OWNER] or reporter_mail.SENDER not in addresses("To")
            or re.sub(r"^(?:re:\s*)+", "", str(message.get("Subject", "")), flags=re.I) != subject
            or not message.get("In-Reply-To") or not message.get("Message-ID")):
        return None
    body = message.get_body(preferencelist=("plain",))
    if not body:
        return None
    text = re.split(r"(?im)^\s*(?:>|On .+wrote:\s*$|-----Original Message-----)", body.get_content(), maxsplit=1)[0].strip()
    if not text or len(text) > 10000:
        return None
    return {"message_id": str(message["Message-ID"]), "text": text, "applied": {}}


def read_replies(directory, state, config):
    files = []
    pending = questions(state, config)
    for path in directory.glob("digest-*.json"):
        record = json.loads(path.read_text())
        if record["scope"] == review.authorization_scope(config) and (
                any(pending.get(q["report_id"]) == q for q in record["rows"])
                or any(not r.get("confirmed") for r in record["replies"].values())):
            files.append((path, record))
    if not files:
        return []
    settings = json.loads((state / "mailbox.json").read_text())
    if settings["host"] != "imap.gmail.com" or settings["username"].lower() != OWNER:
        raise ValueError("The configured mailbox must be Yoav's Gmail account")
    found = []
    with report_inbox.connect(settings) as mail:
        select_sent(mail)
        for path, record in files:
            subject = record["payload"]["subject"]
            for uid in report_inbox.matching(mail, subject):
                key = uid.decode("ascii")
                if key not in record["replies"]:
                    status, parts = mail.uid("fetch", uid, "(BODY.PEEK[]<0.131072>)")
                    if status != "OK":
                        raise RuntimeError("Owner reply fetch failed")
                    raw = next(data for data in parts if isinstance(data, tuple))[1]
                    reply = owner_reply(BytesParser(policy=policy.default).parsebytes(raw), subject)
                    if reply:
                        record["replies"][key] = reply
                        review.save_json(path, record)
            for key, reply in record["replies"].items():
                if not reply.get("confirmed"):
                    found.append({"file": str(path), "reply": key})
    return found


def process(directory, state, config, args):
    if not re.fullmatch("[0-9a-f]{24}", args.digest):
        raise ValueError("Invalid digest")
    path = directory / ("digest-" + args.digest + ".json")
    record = json.loads(path.read_text())
    if record["scope"] != review.authorization_scope(config):
        raise ValueError("The digest belongs to another review scope")
    reply = record["replies"][args.reply]
    if reply.get("confirmed"):
        return {"confirmed": True}
    if args.command == "apply":
        if not 1 <= args.row <= len(record["rows"]):
            raise ValueError("Unknown row")
        q = record["rows"][args.row - 1]
        key = str(args.row)
        if key in reply["applied"]:
            if reply["applied"][key] != args.decision:
                raise ValueError("A different decision was already applied to this row")
            return {"applied": True}
        auth = review.authorizations(state, config)
        saved = auth[args.decision].get(q["report_id"], {})
        if saved.get("email_message_id") != reply["message_id"]:
            with tempfile.NamedTemporaryFile(mode="w", dir=state) as note:
                note.write(reply["text"])
                note.flush()
                review.decide_authorization(state, q["report_id"], decision=args.decision,
                                            user_response_file=Path(note.name), email_question=q,
                                            email_message_id=reply["message_id"])
        reply["applied"][key] = args.decision
    else:
        current = questions(state, config)
        lines = []
        for i, q in enumerate(record["rows"], 1):
            row = review.BugAPI(config).get(q["report_id"])
            decision = review.stored_decision(config, row)
            label = "Pending your decision" if current.get(q["report_id"]) == q else {
                "approved": "Approved for repair", "declined": "Closed as unapproved"}.get(decision, "No longer pending")
            lines.append(f"{i}. {label} — {q['summary']}")
        msg = reply["message_id"]
        payload = {"from": f"BuildPlay <{reporter_mail.SENDER}>", "to": [OWNER], "reply_to": reporter_mail.SENDER,
                   "subject": "Re: " + record["payload"]["subject"], "headers": {"In-Reply-To": msg, "References": msg},
                   "text": "\n".join(lines) + "\n\nFor any pending rows, reply with the row number and approve or decline."}
        ack = directory / ("confirmation-" + hashlib.sha256(msg.encode()).hexdigest() + ".json")
        if not ack.exists():
            review.save_json(ack, {"created": time.time(), "payload": payload})
        send_once(ack, json.loads(ack.read_text()), config)
        reply["confirmed"] = True
    review.save_json(path, record)
    return {"recorded": True}


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("digest")
    commands.add_parser("replies")
    for command in ("apply", "confirm"):
        sub = commands.add_parser(command)
        sub.add_argument("digest")
        sub.add_argument("reply")
        if command == "apply":
            sub.add_argument("row", type=int)
            sub.add_argument("decision", choices=("approved", "declined"))
    args = parser.parse_args()
    state = review.DEFAULT_STATE
    config = review.configuration(state)
    directory = state / "owner-approval-mail"
    directory.mkdir(mode=0o700, exist_ok=True)
    with (directory / "mail.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if args.command == "digest":
            result = digest(directory, state, config, review.BugAPI(config))
        elif args.command == "replies":
            result = read_replies(directory, state, config)
        else:
            result = process(directory, state, config, args)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
