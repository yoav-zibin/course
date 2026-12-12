"""Configure and read the BuildPlay report mailbox on the review VM."""
import argparse
from email import policy
from email.parser import BytesParser
from email.utils import getaddresses
import fcntl
import getpass
import hashlib
import imaplib
import json
import os
import re
import secrets
import ssl
import sqlite3
from contextlib import closing
from pathlib import Path
import sys
import tempfile

import review

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from outbound_mail import DATABASE as OUTBOX_DATABASE


def connect(settings):
    mail = imaplib.IMAP4_SSL(settings["host"], timeout=20, ssl_context=ssl.create_default_context())
    try:
        mail.login(settings["username"], settings["password"])
        if mail.select("INBOX", readonly=True)[0] != "OK":
            raise ValueError("Cannot open INBOX")
    except BaseException:
        mail.logout()
        raise
    return mail


def report_folders(mail):
    # Gmail All Mail includes archived and labeled conversations. Select it
    # once so a message that also has the Inbox label appears only once.
    status, folders = mail.list()
    if status != "OK":
        raise RuntimeError("Cannot discover report mail folders")
    primary = ("Inbox", b"INBOX")
    spam = None
    for row in folders:
        if not isinstance(row, bytes):
            continue
        flags, _, location = row.partition(b") ")
        attributes = flags.lower().lstrip(b"(").split()
        _, _, name = location.partition(b" ")
        if b"\\all" in attributes:
            primary = ("All Mail", name)
        elif b"\\junk" in attributes:
            spam = ("Spam", name)
    for label, name in [primary] + ([spam] if spam else []):
        if mail.select(name, readonly=True)[0] != "OK":
            raise RuntimeError(f"Cannot open {label} for report lookup")
        yield label


def matching(mail, subject):
    status, data = mail.uid("search", None, "SUBJECT", '"' + subject + '"')
    if status != "OK":
        raise RuntimeError("Mailbox search failed")
    return data[0].split()


def outgoing_to(message, contact):
    senders = [a.casefold() for _, a in getaddresses(message.get_all("From", []))]
    recipients = [a.casefold() for _, a in getaddresses(message.get_all("To", []))]
    return senders in (["admin@buildplay.fun"], ["yoavgamingcoursezibin@gmail.com"]) and contact.casefold() in recipients


def previous_outgoing(state, identifier, address):
    """Find an earlier message to this reporter, including receipts from older senders."""
    subject = "BuildPlay report " + review.report_id(identifier)
    # Resend deliveries have no Gmail Sent copy. Match the delivered root
    # by exact subject and accepted envelope recipient in the private outbox.
    if OUTBOX_DATABASE.exists():
        with closing(sqlite3.connect(OUTBOX_DATABASE.as_uri() + "?mode=ro", uri=True)) as db:
            root = db.execute("""SELECT a.message_id FROM attempts a JOIN messages m ON m.id=a.mail
                WHERE a.provider='resend' AND a.outcome='Resend accepted'
                  AND json_extract(m.payload, '$.subject')=?
                  AND EXISTS (SELECT 1 FROM json_each(a.accepted) WHERE value=? COLLATE NOCASE)
                ORDER BY a.id DESC LIMIT 1""", (subject, address)).fetchone()
            if root:
                return root[0]
    with connect(json.loads((state / "mailbox.json").read_text())) as mail:
        for _ in report_folders(mail):
            for uid in reversed(matching(mail, subject)):
                status, parts = mail.uid("fetch", uid, "(BODY.PEEK[HEADER.FIELDS (FROM TO SUBJECT MESSAGE-ID)])")
                if status != "OK":
                    raise RuntimeError("Cannot read report thread headers")
                for part in parts:
                    if not isinstance(part, tuple):
                        continue
                    message = BytesParser(policy=policy.default).parsebytes(part[1])
                    title = re.sub(r"^(?:re:\s*)+", "", str(message.get("Subject", "")), flags=re.I)
                    parent = str(message.get("Message-ID", "")).strip()
                    if (title.strip().casefold() == subject.casefold() and outgoing_to(message, address)
                            and re.fullmatch(r"<[^<>\s@]+@[^<>\s@]+>", parent)):
                        return parent
    return None


def read_thread(mail, subject, contact, folder):
    messages = []
    for uid in matching(mail, subject)[-50:]:
        status, data = mail.uid("fetch", uid, "(BODY.PEEK[]<0.262144>)")
        if status != "OK":
            raise RuntimeError("Mailbox message fetch failed")
        for part in data:
            if not isinstance(part, tuple):
                continue
            message = BytesParser(policy=policy.default).parsebytes(part[1])
            sender = [addr.lower() for _, addr in getaddresses(message.get_all("From", []))]
            if sender != [contact] and not outgoing_to(message, contact):
                continue
            if str(message.get("Subject", "")).casefold().split(":")[-1].strip() != subject.casefold():
                continue
            body = message.get_body(preferencelist=("plain", "html"))
            messages.append({"folder": folder, "sender": sender[0], "date": str(message.get("Date", "")),
                             "message_id": str(message.get("Message-ID", "")),
                             "text": str(body.get_content())[:16000] if body else ""})
    return messages


def decline_replies(mail, state):
    """Discover new reporter messages in all decline conversations with one search per folder."""
    path = state / "decline-inbox.json"
    config = review.configuration(state)
    api = review.BugAPI(config)
    with (state / "decline-inbox.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        saved = json.loads(path.read_text()) if path.exists() else {"folders": {}, "pending": {}}
        for folder in report_folders(mail):
            validity = mail.response("UIDVALIDITY")[1][0].decode()
            previous = saved["folders"].get(folder, {})
            after = previous.get("uid", 0) if previous.get("validity") == validity else 0
            # Snapshot UIDNEXT at SELECT, before SEARCH; later arrivals get the next pass.
            end = int(mail.response("UIDNEXT")[1][0]) - 1
            if end <= after:
                continue
            status, data = mail.uid("search", None, "UID", f"{after + 1}:{end}",
                                    "SUBJECT", '"BuildPlay report"', "NOT", "FROM", '"admin@buildplay.fun"')
            if status != "OK":
                raise RuntimeError("Could not check BuildPlay replies")
            for uid in data[0].split():
                status, data = mail.uid("fetch", uid, "(BODY.PEEK[HEADER.FIELDS (SUBJECT FROM MESSAGE-ID)])")
                if status != "OK":
                    raise RuntimeError("Could not fetch report reply headers")
                for part in data:
                    if not isinstance(part, tuple):
                        continue
                    message = BytesParser(policy=policy.default).parsebytes(part[1])
                    match = re.fullmatch(r"(?:Re:\s*)*BuildPlay report ([a-f0-9]{32})",
                                         str(message.get("Subject", "")).strip(), re.I)
                    if not match:
                        continue
                    identifier = match[1].lower()
                    if not any((state / directory / (identifier + ".json")).exists()
                               for directory in ("decline-conversations", "digest-threads")):
                        continue
                    row = api.get(identifier)
                    address = review.correspondence_address(state, config, row)
                    senders = [addr.casefold() for _, addr in getaddresses(message.get_all("From", []))]
                    parent = str(message.get("Message-ID", "")).strip()
                    if (address and senders == [address.casefold()] and
                            re.fullmatch(r"<[^<>\s@]+@[^<>\s@]+>", parent)):
                        saved["pending"].setdefault(identifier, {})[parent] = True
                saved["folders"][folder] = {"validity": validity, "uid": int(uid)}
                review.save_json(path, saved)
            saved["folders"][folder] = {"validity": validity, "uid": end}
            review.save_json(path, saved)
        for identifier, parents in list(saved["pending"].items()):
            ledger = state / "reporter-mail" / (identifier + ".json")
            history = json.loads(ledger.read_text()) if ledger.exists() else {}
            for parent in list(parents):
                key = "reply-" + hashlib.sha256(parent.encode()).hexdigest()
                if history.get(key, {}).get("provider_id"):
                    del parents[parent]
            if parents:
                print(identifier)
            else:
                del saved["pending"][identifier]
        review.save_json(path, saved)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("setup", "check", "probe", "verify", "thread", "decline-replies"))
    parser.add_argument("report_id", nargs="?")
    args = parser.parse_args()
    os.umask(0o077)
    state = review.DEFAULT_STATE
    settings_path = state / "mailbox.json"
    if args.command == "setup":
        settings = {"host": input("IMAP host [imap.gmail.com]: ").strip() or "imap.gmail.com",
                    "username": input("Mailbox login: ").strip(),
                    "password": getpass.getpass("Mailbox app password: ")}
        if settings["host"] == "imap.gmail.com":
            settings["password"] = settings["password"].replace(" ", "")
        with connect(settings):
            review.save_json(settings_path, settings)
        print("Saved verified mailbox access.")
        return
    probe = state / "mailbox-probe.json"
    if args.command == "probe":
        subject = "BuildPlay routing check " + secrets.token_hex(8)
        review.save_json(probe, {"subject": subject})
        print("Send an email from another account to admin@buildplay.fun with this subject:")
        print(subject)
        return
    if settings_path.stat().st_mode & 0o077:
        raise ValueError("Mailbox settings must be private (mode 600)")
    with connect(json.loads(settings_path.read_text())) as mail:
        if args.command == "decline-replies":
            decline_replies(mail, state)
        elif args.command == "verify":
            subject = json.loads(probe.read_text())["subject"]
            if not any(matching(mail, subject) for _ in report_folders(mail)):
                raise SystemExit("The routing check was not found in the report folders.")
            print("Verified incoming mail at admin@buildplay.fun.")
        elif args.command == "thread":
            identifier = review.report_id(args.report_id)
            config = review.configuration(state)
            row = review.BugAPI(config).get(identifier)
            address = review.correspondence_address(state, config, row)
            if not address:
                raise ValueError("This report has no email conversation")
            messages = []
            thread = state / "digest-threads" / (identifier + ".json")
            anchors = json.loads(thread.read_text()) if thread.exists() else []
            for folder in report_folders(mail):
                for anchor in dict.fromkeys([identifier, *anchors]):
                    messages.extend(read_thread(mail, "BuildPlay report " + review.report_id(anchor), address.lower(), folder))
            with tempfile.NamedTemporaryFile(mode="w", dir=state, prefix="mail-thread-", delete=False) as out:
                json.dump(messages, out)
            print(f"{len(messages)} matching messages in {out.name}")
        else:
            print("Verified read access to INBOX.")


if __name__ == "__main__":
    main()
