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
ALERT_RECIPIENT = "yoav.zibin@gmail.com"


def submission_content(row, report_text, address):
    submitted = datetime.fromisoformat(row["created_at"]).astimezone(ZoneInfo("America/New_York"))
    name = row["user"].get("display_name")
    reporter = f"{name} ({address})" if name else address
    text = (f"Your submitted report\n{report_text}\n\n"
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
    return text, attachments


def receipt_content(row, report_text):
    details, attachments = submission_content(row, report_text, row["contact_email"])
    return ("BuildPlay accepted your report for review.\n\n" + details +
            "\n\nReply to this email to add details to this report."), attachments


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
        address = review.correspondence_address(state, config, row)
        if not address:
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
            new_thread = kind in ("decision-update", "decline") and not parent and stage is None
            if not new_thread and (not parent or not re.fullmatch(r"<[^<>\s@]+@[^<>\s@]+>", parent)):
                raise ValueError("Use the Message-ID of the matching mailbox thread")
            if stage == "receipt":
                raise ValueError("Wait for the acceptance email before replying")
            if kind == "decision-update":
                selected = json.loads((state / "decision-updates" / (identifier + ".json")).read_text())
                if (selected["reporter_user_id"] != row["reporter_user_id"] or selected["address"] != address
                        or selected["updated_at"] != row["updated_at"] or selected["stage"] != row["workflow_stage"]):
                    raise ValueError("Review the changed report before sending its decision update")
                if row["workflow_stage"] == "rolled_out" and not review.includes_revision(
                        config, row.get("commit"), review.live_web_revision(api)):
                    raise ValueError("The recorded fixing revision is not verified on the website")
                message = selected["message"]
            else:
                message = body.read_text().strip()
            if not 5 <= len(message) <= 4000:
                raise ValueError("Write a 5–4000 character player-facing message")
            payload["text"] = message
            if not new_thread:
                payload.update(subject="Re: " + payload["subject"],
                               headers={"In-Reply-To": parent, "References": parent})
            if kind == "question":
                if row["status"] == "handled":
                    raise ValueError("Questions require an unresolved report")
                event += "-" + hashlib.sha256((parent + message).encode()).hexdigest()
                payload["text"] += "\n\nYour report is still open. Please reply here."
            elif kind == "decline":
                if review.stored_decision(config, row) != "declined":
                    raise ValueError("A current recorded decline is required")
                event += "-" + row["authorization"]["decided_at"]
                payload["text"] += ("\n\nPlease reply to this email if you disagree, if we misunderstood "
                                    "what happened, or if you have another example. Codex will review your reply.")
            elif kind == "decision-update":
                payload["text"] += ("\n\nWould you like us to change something, or did we misunderstand your report? "
                                    "Reply here with what you would like to work differently. Codex will review your reply.")
            elif kind == "reply":
                event += "-" + hashlib.sha256(parent.encode()).hexdigest()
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
        elif kind == "decision-update" or (kind == "decline" and new_thread):
            details, attachments = submission_content(row, report_text, address)
            payload["text"] = f"Response from Codex\n\n{payload['text']}\n\n{details}"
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
        if kind in ("decline", "decision-update"):
            conversations = state / "decline-conversations"
            conversations.mkdir(mode=0o700, exist_ok=True)
            review.save_json(conversations / (identifier + ".json"), {"event": event, "reporter_user_id": row["reporter_user_id"], "address": address})
        if kind in ("receipt", "release"):
            api.request("/admin/bug-reports/" + identifier + "/mail/" + kind, method="POST")


def pending_decision_updates(state):
    for path in sorted((state / "decision-updates").glob("*.json")):
        ledger = state / "reporter-mail" / path.name
        if ledger.exists() and json.loads(ledger.read_text()).get("decision-update", {}).get("provider_id"):
            continue
        yield review.report_id(path.stem)


def pending_declines(state, config, api):
    local = review.authorizations(state, config)["declined"]
    records = {row["id"]: row for page in api.pages(status="escalated") for row in page
               if review.stored_decision(config, row) == "declined"}
    for identifier in sorted(records.keys() | local.keys()):
        row = records.get(identifier) or api.get(identifier)
        if review.stored_decision(config, row) != "declined":
            continue
        notice = state / "decline-conversations" / (identifier + ".json")
        event = "decline-" + row["authorization"]["decided_at"]
        if notice.exists() and json.loads(notice.read_text())["event"] == event:
            continue
        if review.correspondence_address(state, config, row) or review.correspondence_address(state, config, api.get(identifier)):
            yield identifier


def check_queue(state, config, api):
    marker = state / "mail-backlog-alert.json"
    with (state / "mail-backlog-alert.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        receipts = set(api.mail_queue("receipt"))
        releases = set(api.mail_queue("release"))
        total = len(receipts | releases) + sum(1 for _ in pending_declines(state, config, api))
        total += sum(1 for _ in pending_decision_updates(state))
        if total <= 60:
            marker.unlink(missing_ok=True)
            return total
        if marker.exists():
            alert = json.loads(marker.read_text())
        else:
            observed = datetime.now(ZoneInfo("America/New_York")).strftime("%b %d at %I:%M %p %Z")
            alert = {"key": "mail-backlog/" + uuid.uuid4().hex,
                     "text": (f"At {observed}, {total} outbound report emails were pending. "
                              f"The send limit is one email per minute. At that rate, clearing this "
                              f"backlog takes about {total} minutes if no more messages arrive.")}
            review.save_json(marker, alert)
        if not alert.get("provider_id"):
            payload = {"from": "BuildPlay <" + SENDER + ">", "to": [ALERT_RECIPIENT],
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
    commands.add_parser("pending-declines")
    for kind in ("question", "release", "decline", "reply"):
        sub = commands.add_parser(kind)
        sub.add_argument("id")
        sub.add_argument("--body", type=Path, required=True)
        sub.add_argument("--parent", required=kind != "decline")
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
    elif args.command == "pending-declines":
        for identifier in pending_declines(args.state_dir, config, api):
            print(identifier)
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
        parents = args.state_dir / "latest-two-parents.json"
        for identifier in pending_decision_updates(args.state_dir):
            selected = json.loads((args.state_dir / "decision-updates" / (identifier + ".json")).read_text())
            parent = json.loads(parents.read_text()).get(identifier) if parents.exists() else None
            if selected["thread_exists"] and not parent:
                continue
            try:
                send(args.state_dir, config, api, identifier, "decision-update", parent=parent)
            except (ValueError, OSError, RuntimeError):
                failures += 1
        if failures:
            raise RuntimeError(f"{failures} report emails require retry or mailbox reconciliation")
    else:
        send(args.state_dir, config, api, args.id, args.command, body=args.body,
             screenshot=getattr(args, "screenshot", None), parent=args.parent)


if __name__ == "__main__":
    try:
        main()
    except urllib.error.HTTPError as error:
        sys.exit(f"Email provider returned HTTP {error.code}")
