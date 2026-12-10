"""Deliver and thread private correspondence about manual player reports."""
import argparse
from datetime import datetime
import base64
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import time
import urllib.error
import urllib.request
import uuid
from zoneinfo import ZoneInfo

import review

SENDER = "admin@buildplay.fun"


def receipt_content(row, report_text):
    submitted = datetime.fromisoformat(row["created_at"]).astimezone(ZoneInfo("America/New_York"))
    name = row["user"].get("display_name")
    reporter = f"{name} ({row['contact_email']})" if name else row["contact_email"]
    text = (f"BuildPlay accepted your report for review.\n\n"
            f"Your submitted report\n{report_text}\n\n"
            f"Reported by: {reporter}\nSubmitted: {submitted:%b %d, %Y at %I:%M %p %Z}\n"
            f"Report ID: {row['id']}\n")
    attachments = []
    if row.get("screenshot"):
        header, content = row["screenshot"].split(",", 1)
        extension = {"data:image/jpeg;base64": "jpg", "data:image/png;base64": "png"}[header]
        filename = f"submitted-screenshot.{extension}"
        attachments.append({"filename": filename, "content": content})
        text += f"Screenshot: attached as {filename}"
    else:
        text += "Screenshot: none submitted"
    return text + "\n\nReply to this email to add details to this report.", attachments


def deliver(config, payload, key):
    settings = json.loads(Path(config["server_config"]).read_text())["auth"]["email"]
    if (settings["provider"], settings["smtp_host"], settings["smtp_from_address"]) != (
            "smtp", "smtp.resend.com", SENDER):
        raise ValueError("Configure the BuildPlay report sender")
    request = urllib.request.Request("https://api.resend.com/emails", data=json.dumps(payload).encode(),
                                     headers={"Authorization": "Bearer " + settings["smtp_password"],
                                              "Content-Type": "application/json", "Idempotency-Key": key,
                                              "User-Agent": "BuildPlay-report-mail/1"})
    with urllib.request.build_opener(review.NoRedirect).open(request, timeout=20) as response:
        return str(uuid.UUID(json.load(response)["id"]))


def rate_limited_delivery(config, payload, key):
    with review.mail_slot("delivery"):
        return deliver(config, payload, key)


def send(state, config, api, identifier, kind, *, body=None, screenshot=None, parent=None):
    directory = state / "reporter-mail"
    directory.mkdir(mode=0o700, exist_ok=True)
    identifier = review.report_id(identifier)
    with (directory / (identifier + ".lock")).open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        row = api.get(identifier)
        user = row.get("user") or {}
        address = row.get("contact_email")
        if (row.get("automatic") is not False or not review.reporter_identity(row)[0]
                or user.get("is_guest") is not False or not address
                or not set(user.get("linked_account_kinds", ())).intersection({"google", "email"})):
            raise ValueError("Report is ineligible for correspondence")
        stage = row.get("mail_stage")
        payload = {"from": "BuildPlay <" + SENDER + ">", "reply_to": SENDER, "to": [address],
                   "subject": "BuildPlay report " + identifier}
        if address.casefold() != SENDER:
            payload["bcc"] = [SENDER]
        event = kind
        if kind == "receipt" and stage != "receipt":
            return
        if kind != "receipt":
            if not parent or not re.fullmatch(r"<[^<>\s@]+@[^<>\s@]+>", parent):
                raise ValueError("Use the Message-ID of the matching mailbox thread")
            if stage == "receipt":
                raise ValueError("Wait for the acceptance email before replying")
            message = body.read_text().strip()
            if not 5 <= len(message) <= 4000:
                raise ValueError("Write a 5–4000 character player-facing message")
            payload.update(subject="Re: " + payload["subject"], text=message,
                           headers={"In-Reply-To": parent, "References": parent})
            if kind == "question":
                if row["status"] == "handled":
                    raise ValueError("Questions require an unresolved report")
                event += "-" + hashlib.sha256((parent + message).encode()).hexdigest()
                payload["text"] += "\n\nYour report is still open. Please reply here."
            else:
                if (stage != "release" or row.get("workflow_stage") != "rolled_out"
                        or not row.get("rolled_out_at") or not review.includes_revision(
                            config, row.get("commit"), review.live_web_revision(api))):
                    raise ValueError("The fixed revision must be verified on the live website")
                evidence = screenshot.read_bytes()
                if len(evidence) > 5_000_000 or not evidence.startswith(b"\x89PNG\r\n\x1a\n"):
                    raise ValueError("Attach a production screenshot in PNG format under 5 MB")
                payload["attachments"] = [{"filename": "buildplay-fix.png",
                                           "content": base64.b64encode(evidence).decode()}]
                event += "-" + row["commit"]
        report_text = row.get("text")
        if not isinstance(report_text, str) or not report_text.strip():
            raise ValueError("The submitted report text is missing")
        if kind == "receipt":
            payload["text"], attachments = receipt_content(row, report_text)
            if attachments:
                payload["attachments"] = attachments
        else:
            quoted_report = "\n".join("> " + line for line in report_text.split("\n"))
            payload["text"] = f"Response from Codex\n\n{payload['text']}\n\nYour submitted report\n\n{quoted_report}"
        path = directory / (identifier + ".json")
        history = json.loads(path.read_text()) if path.exists() else {}
        entry = history.setdefault(event, {"started": time.time()})
        if not entry.get("provider_id"):
            digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
            if entry.get("digest", digest) != digest or time.time() - entry["started"] >= 23 * 3600:
                raise ValueError("Reconcile the previous delivery attempt with the mailbox before retrying")
            entry["digest"] = digest
            review.save_json(path, history)
            entry["provider_id"] = rate_limited_delivery(config, payload, "report/" + identifier + "/" + event)
            review.save_json(path, history)
        if kind in ("receipt", "release"):
            api.request("/admin/bug-reports/" + identifier + "/mail/" + kind, method="POST")


def check_queue(state, config, api):
    marker = state / "mail-backlog-alert.json"
    with (state / "mail-backlog-alert.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        receipts = set(api.mail_queue("receipt"))
        releases = set(api.mail_queue("release"))
        total = len(receipts | releases)
        if total <= 60:
            marker.unlink(missing_ok=True)
            return total
        if marker.exists():
            alert = json.loads(marker.read_text())
        else:
            observed = datetime.now(ZoneInfo("America/New_York")).strftime("%b %d at %I:%M %p %Z")
            alert = {"key": "mail-backlog/" + uuid.uuid4().hex,
                     "text": (f"At {observed}, {total} reports were waiting for outbound email. "
                              f"The send limit is one email per minute. At that rate, clearing this "
                              f"backlog takes about {total} minutes if no more messages arrive.")}
            review.save_json(marker, alert)
        if not alert.get("provider_id"):
            payload = {"from": "BuildPlay <" + SENDER + ">", "to": [SENDER],
                       "subject": "BuildPlay alert: outbound email queue exceeded 60", "text": alert["text"]}
            alert["provider_id"] = rate_limited_delivery(config, payload, alert["key"])
            review.save_json(marker, alert)
        return total


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--state-dir", type=Path, default=review.DEFAULT_STATE)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("receipts")
    commands.add_parser("check-queue")
    commands.add_parser("pending-releases")
    trust = commands.add_parser("trust")
    trust.add_argument("user_id", type=uuid.UUID)
    trust.add_argument("setting", choices=["on", "off"])
    for kind in ("question", "release"):
        sub = commands.add_parser(kind)
        sub.add_argument("id")
        sub.add_argument("--body", type=Path, required=True)
        sub.add_argument("--parent", required=True)
        if kind == "release":
            sub.add_argument("--screenshot", type=Path, required=True)
    args = parser.parse_args()
    config = review.configuration(args.state_dir)
    api = review.BugAPI(config)
    if args.command == "trust":
        setting = args.setting == "on"
        result = api.request(f"/admin/report-trust/{args.user_id}?trusted={str(setting).lower()}", method="PUT")
        if result.get("trusted") is not setting:
            raise RuntimeError("Trust update was not confirmed")
    elif args.command == "check-queue":
        print(f"Pending outbound reports: {check_queue(args.state_dir, config, api)}")
    elif args.command == "pending-releases":
        for identifier in api.mail_queue("release"):
            print(identifier)
    elif args.command == "receipts":
        failures = 0
        for identifier in api.mail_queue("receipt"):
            try:
                send(args.state_dir, config, api, identifier, "receipt")
            except (ValueError, OSError, RuntimeError):
                failures += 1
        if failures:
            raise RuntimeError(f"{failures} report receipts require retry or mailbox reconciliation")
    else:
        send(args.state_dir, config, api, args.id, args.command, body=args.body,
             screenshot=getattr(args, "screenshot", None), parent=args.parent)


if __name__ == "__main__":
    try:
        main()
    except urllib.error.HTTPError as error:
        sys.exit(f"Email provider returned HTTP {error.code}")
