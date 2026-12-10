"""Configure and read the BuildPlay report mailbox on the review VM."""
import argparse
from email import policy
from email.parser import BytesParser
from email.utils import getaddresses
import getpass
import imaplib
import json
import os
import secrets
import ssl
import tempfile

import review


class ReportMailbox(imaplib.IMAP4_SSL):
    def _simple_command(self, name, *args):
        # imaplib uses this path for handshake, login, folder selection, LIST,
        # UID SEARCH, individual UID FETCH requests, and logout.
        with review.mail_slot("read"):
            return super()._simple_command(name, *args)


def connect(settings):
    mail = ReportMailbox(settings["host"], timeout=20, ssl_context=ssl.create_default_context())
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
            outgoing = sender == ["admin@buildplay.fun"] and contact in [
                addr.lower() for _, addr in getaddresses(message.get_all("To", []))]
            if sender != [contact] and not outgoing:
                continue
            if str(message.get("Subject", "")).casefold().split(":")[-1].strip() != subject.casefold():
                continue
            body = message.get_body(preferencelist=("plain", "html"))
            messages.append({"folder": folder, "sender": sender[0], "date": str(message.get("Date", "")),
                             "message_id": str(message.get("Message-ID", "")),
                             "text": str(body.get_content())[:16000] if body else ""})
    return messages


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("setup", "check", "probe", "verify", "thread"))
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
        if args.command == "verify":
            subject = json.loads(probe.read_text())["subject"]
            if not any(matching(mail, subject) for _ in report_folders(mail)):
                raise SystemExit("The routing check was not found in the report folders.")
            print("Verified incoming mail at admin@buildplay.fun.")
        elif args.command == "thread":
            identifier = review.report_id(args.report_id)
            row = review.BugAPI(review.configuration(state)).get(identifier)
            if row.get("automatic") is not False or not row.get("contact_email"):
                raise ValueError("This report has no email conversation")
            messages = []
            for folder in report_folders(mail):
                messages.extend(read_thread(mail, "BuildPlay report " + identifier, row["contact_email"].lower(), folder))
            with tempfile.NamedTemporaryFile(mode="w", dir=state, prefix="mail-thread-", delete=False) as out:
                json.dump(messages, out)
            print(f"{len(messages)} matching messages in {out.name}")
        else:
            print("Verified read access to INBOX.")


if __name__ == "__main__":
    main()
