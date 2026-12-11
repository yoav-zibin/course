"""Send the hourly review's private, per-reporter digests."""
import argparse
import base64
import fcntl
import hashlib
import html
import json
import os
from collections import defaultdict
from datetime import datetime
from pathlib import Path
import re
import time
from zoneinfo import ZoneInfo

import reporter_mail
import review


def original(report, address, reporter_name=None):
    identifier = report["id"]
    user = report.get("user") or {}
    diagnostics = report.get("diagnostics") or {}
    context = diagnostics.get("context")
    metadata = {**diagnostics, **(context if isinstance(context, dict) else {})}
    agent = metadata.get("userAgent")
    platform = metadata.get("platform") or ("web" if agent else "Unknown")
    native = platform in ("ios", "android")
    browser = "Not applicable" if native else "Unknown"
    if isinstance(agent, str) and agent:
        browser = agent
        for name, pattern in (("Edge", r"Edg(?:A|iOS)?/"), ("Opera", r"OPR/"),
                              ("Firefox", r"(?:Firefox|FxiOS)/"), ("Chrome", r"(?:Chrome|CriOS)/"),
                              ("Safari", r"Version/")):
            match = re.search(pattern + r"([\d.]+)", agent)
            if match:
                browser = name + " " + match[1]
                break
    created = report.get("created_at")
    if created:
        created = datetime.fromisoformat(created).astimezone(ZoneInfo("America/New_York")).strftime("%b %d, %Y %I:%M %p %Z")
    lines = [report.get("text") or "No feedback text recorded", "",
             f"Report ID: {identifier}", f"Submitted: {created or 'Unknown'}",
             f"Submitted by: {user.get('display_name') or reporter_name or 'Unknown'} ({address or 'No email recorded'})",
             f"Linked sign-in methods: {', '.join(user.get('linked_account_kinds') or []) or 'None recorded'}",
             f"Client: {'Native ' if native else ''}{platform}",
             f"Browser: {browser}"]
    for key, label in [('platformVersion', 'OS version'), ('appVersion', 'App version'),
                       ('nativeBuild', 'Build'), ('screen', 'Screen'), ('path', 'Page'), ('url', 'URL')]:
        if metadata.get(key) is not None:
            lines.append(f"{label}: {metadata[key]}")
    attachments = []
    if report.get("screenshot"):
        header, image = report["screenshot"].split(",", 1)
        extension = {"data:image/jpeg;base64": "jpg", "data:image/png;base64": "png"}[header]
        name = f"{identifier}-original.{extension}"
        attachments.append({"filename": name, "content": image})
        lines.append(f"Original screenshot: {name}")
    else:
        lines.append("Original screenshot: none submitted")
    if diagnostics:
        name = f"{identifier}-diagnostics.json"
        data = json.dumps(diagnostics, ensure_ascii=False, indent=2).encode()
        attachments.append({"filename": name, "content": base64.b64encode(data).decode()})
        lines.append(f"Submitted diagnostics: {name}")
    return "\n".join(lines), attachments


def section(report, address, status, reply, heading, reporter_name=None):
    details, files = original(report, address, reporter_name)
    text = f"{heading}\nOriginal submission\n{details}\n\nStatus: {status}\nCodex investigation and reply\n{reply}"
    def escaped(value):
        return html.escape(value).replace("\n", "<br>")
    rich = (f"<h2>{escaped(heading)}</h2><h3>Original submission</h3><p>{escaped(details)}</p>"
            f"<p><strong>{escaped(status)}</strong></p><h3>Codex investigation and reply</h3><p>{escaped(reply)}</p>")
    return text, rich, files


STATUS = {"unhandled": "Open", "in_progress": "Open — in progress", "awaiting_approval": "Awaiting approval",
          "approved": "Approved — implementation pending", "declined": "Closed — declined",
          "released": "Open — awaiting rollout verification", "rolled_out": "Closed — addressed and rolled out",
          "handled": "Closed"}


def prepare(config, api, items, address):
    texts, blocks, attachments, events = [], [], [], []
    for index, (report, item) in enumerate(items, 1):
        identifier = report["id"]
        if report["updated_at"] != item["updated_at"] or report.get("mail_stage") == "receipt":
            raise ValueError(f"Refresh {identifier} after its receipt or status change")
        stage = report["workflow_stage"]
        reason, reply = item["reason"].strip(), item["reply"].strip()
        if not reason or not reply:
            raise ValueError(f"Explain the outcome and investigation for {identifier}")
        text, block, files = section(report, address, STATUS[stage] + " — " + reason, reply, f"Report {index}")
        texts.append(text)
        blocks.append(block)
        attachments.extend(files)
        event = {"id": identifier, "user": report["reporter_user_id"], "address": address}
        if stage == "declined":
            event["decline"] = "decline-" + report["authorization"]["decided_at"]
        if report.get("mail_stage") == "release":
            if stage != "rolled_out" or not review.includes_revision(config, report.get("commit"), review.live_web_revision(api)):
                raise ValueError(f"Verify the rollout of {identifier}")
            png = Path(item["fix_screenshot"]).read_bytes()
            if not png.startswith(b"\x89PNG\r\n\x1a\n") or len(png) > 5_000_000:
                raise ValueError("Use a shareable production PNG under 5 MB")
            attachments.append({"filename": identifier + "-fix.png", "content": base64.b64encode(png).decode()})
            event["release"] = True
        for parent in item.get("answered", []):
            if not re.fullmatch(r"<[^<>\s@]+@[^<>\s@]+>", parent):
                raise ValueError("Invalid reply Message-ID")
        event["answered"] = item.get("answered", [])
        events.append(event)
    footer = "Reply with the report ID or number if you have a question or new details."
    payload = {"from": f"BuildPlay <{reporter_mail.SENDER}>", "reply_to": reporter_mail.SENDER,
               "to": [address], "subject": "BuildPlay report " + events[0]["id"],
               "text": "\n\n".join(texts + [footer]), "html": "".join(blocks) + "<p>" + footer + "</p>",
               "attachments": attachments}
    if address.casefold() != reporter_mail.SENDER:
        payload["bcc"] = [reporter_mail.SENDER]
    return {"created": time.time(), "payload": payload, "events": events}


def deliver(path, record, state, config, api):
    if record.get("complete"):
        return
    for event in record["events"]:
        row = api.get(event["id"])
        if (row.get("reporter_user_id") != event["user"]
                or (review.correspondence_address(state, config, row) or "").casefold() != event["address"].casefold()):
            raise ValueError("Reporter identity or address changed")
    if not record.get("provider_id"):
        if time.time() - record["created"] >= 23 * 3600:
            raise ValueError("Reconcile unconfirmed digest delivery in the mailbox")
        record["provider_id"] = reporter_mail.rate_limited_delivery(config, record["payload"], path.stem)
        review.save_json(path, record)
    for event in record["events"]:
        identifier = event["id"]
        ledger = state / "reporter-mail"
        ledger.mkdir(mode=0o700, exist_ok=True)
        with (ledger / (identifier + ".lock")).open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            if event.get("release") and api.get(identifier).get("mail_stage") == "release":
                api.request("/admin/bug-reports/" + identifier + "/mail/release", method="POST")
            if event.get("decline"):
                directory = state / "decline-conversations"
                directory.mkdir(mode=0o700, exist_ok=True)
                review.save_json(directory / (identifier + ".json"), {"event": event["decline"],
                                 "reporter_user_id": event["user"], "address": event["address"]})
            if event["answered"]:
                history_path = ledger / (identifier + ".json")
                history = json.loads(history_path.read_text()) if history_path.exists() else {}
                for parent in event["answered"]:
                    history["reply-" + hashlib.sha256(parent.encode()).hexdigest()] = {"provider_id": record["provider_id"]}
                review.save_json(history_path, history)
    threads = state / "digest-threads"
    threads.mkdir(mode=0o700, exist_ok=True)
    anchor = record["events"][0]["id"]
    for event in record["events"]:
        thread = threads / (event["id"] + ".json")
        anchors = json.loads(thread.read_text()) if thread.exists() else []
        if anchor not in anchors:
            review.save_json(thread, anchors + [anchor])
    record["complete"] = True
    review.save_json(path, record)


def run(state, batch, items):
    config = review.configuration(state)
    api = review.BugAPI(config)
    directory = state / "reporter-digests"
    directory.mkdir(mode=0o700, exist_ok=True)
    with (directory / "delivery.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        groups = defaultdict(list)
        for identifier, item in items.items():
            report = api.get(review.report_id(identifier))
            address = review.correspondence_address(state, config, report)
            if address:
                groups[(report["reporter_user_id"], address.casefold())].append((report, item))
        failures = []
        for (uid, normalized_address), entries in groups.items():
            try:
                key = hashlib.sha256(json.dumps([batch, uid, normalized_address]).encode()).hexdigest()
                path = directory / ("reporter-" + key + ".json")
                if path.exists():
                    record = json.loads(path.read_text())
                    if {r["id"] for r in record["events"]} != {r["id"] for r, _ in entries}:
                        raise ValueError("Retry the original batch manifest")
                else:
                    address = review.correspondence_address(state, config, entries[0][0])
                    record = prepare(config, api, entries, address)
                    review.save_json(path, record)
                deliver(path, record, state, config, api)
            except (OSError, ValueError, RuntimeError, KeyError) as error:
                failures.append(f"{entries[0][0]['id']}: {error}")
        if failures:
            raise RuntimeError("Pending reporter digests: " + "; ".join(failures))


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("batch", help="Scheduled UTC hour, YYYY-MM-DDTHH")
    parser.add_argument("manifest", type=Path)
    args = parser.parse_args()
    hour = datetime.strptime(args.batch, "%Y-%m-%dT%H").strftime("%Y-%m-%dT%H")
    run(review.DEFAULT_STATE, hour, json.loads(args.manifest.read_text()))
