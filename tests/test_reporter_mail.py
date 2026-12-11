"""Exercise mail eligibility and the review delivery guards without sending email."""
from importlib import import_module
from pathlib import Path
from unittest.mock import Mock

import pytest

from game_platform.tests.test_bug_report_quotas import verified_user
from game_platform.tests.test_bug_reports import AUTH, api, payload, store


def test_only_verified_manual_reports_queue_receipts_and_trust_is_private(api):
    verified = verified_user(api, "Reporter", "email")
    for identity, automatic in ((None, False), (api.new_user("Guest"), False),
                                (verified, True), (verified, False)):
        result = api.request("POST", "/bug-reports", as_user=identity,
                             json={**payload(), "automatic": automatic})
        assert result.status_code == 201
    identifier = result.json()["id"]
    path = "/admin/bug-reports/" + identifier
    pending = "/admin/report-mail/receipt"
    assert api.client.get(pending, auth=AUTH).json()["ids"] == [identifier]
    trust = f"/admin/report-trust/{verified}?trusted=true"
    assert api.client.put(trust).status_code == 401
    assert api.client.put(trust, auth=AUTH).json() == {"trusted": True}
    assert api.client.get(path, auth=AUTH).json()["trusted_reporter"] is True
    assert api.client.post(path + "/mail/receipt", auth=AUTH).is_success
    assert api.client.get(pending, auth=AUTH).json()["ids"] == []


def test_mail_retry_and_live_release_gate(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).parents[1] / "ops/bug-reports"))
    mail = import_module("reporter_mail")
    monkeypatch.setattr(mail.review, "DEFAULT_STATE", tmp_path)
    api = Mock()
    row = {"text": "The dialog freezes.\nThen the close button disappears.", "id": "one", "reporter_user_id": "user", "user": {"id": "user", "is_guest": False,
           "linked_account_kinds": ["email"]}, "contact_email": "example@example.test",
           "created_at": "2026-12-10T00:01:00+00:00", "automatic": False, "status": "open", "mail_stage": "receipt"}
    api.get.return_value = row
    delivered = Mock(return_value="provider-id")
    monkeypatch.setattr(mail, "deliver", delivered)
    api.request.side_effect = [RuntimeError("Lost receipt confirmation"), {}]
    with pytest.raises(RuntimeError):
        mail.send(tmp_path, {}, api, "one", "receipt")
    mail.send(tmp_path, {}, api, "one", "receipt")
    assert delivered.call_count == 1
    quoted = "> The dialog freezes.\n> Then the close button disappears."
    receipt = delivered.call_args.args[1]["text"]
    assert row["text"] in receipt and "Screenshot: none submitted" in receipt
    assert "Dec 09, 2026 at 07:01 PM EST" in receipt
    assert "attachments" not in delivered.call_args.args[1]
    body = tmp_path / "message.txt"
    body.write_text("We fixed the dialog.")
    row.update(status="handling", mail_stage="sent")
    with pytest.raises(ValueError, match="live website"):
        mail.send(tmp_path, {}, api, "one", "release", body=body, parent="<copy@example.test>")
    row["automatic"] = True
    with pytest.raises(ValueError, match="ineligible"):
        mail.send(tmp_path, {}, api, "one", "question", body=body, parent="<copy@example.test>")
    assert delivered.call_count == 1

    row["automatic"] = False
    monkeypatch.setattr(mail, "rate_limited_delivery", delivered)
    api.request.side_effect = None
    for kind, message in (("question", "Which button did you press before the dialog froze?"),
                          ("release", "The dialog now closes when you tap Close.")):
        body.write_text(message)
        image = tmp_path / "fix.png"
        if kind == "release":
            row.update(status="handled", mail_stage="release", workflow_stage="rolled_out",
                       rolled_out_at="today", commit="a" * 40)
            monkeypatch.setattr(mail.review, "live_web_revision", lambda api: row["commit"])
            monkeypatch.setattr(mail.review, "includes_revision", lambda *args: True)
            image.write_bytes(b"\x89PNG\r\n\x1a\n")
        mail.send(tmp_path, {}, api, "one", kind, body=body, parent="<copy@example.test>", screenshot=image)
        email = delivered.call_args.args[1]["text"]
        assert "Response from Codex\n\n" + message in email
        assert quoted in email


def test_concurrent_report_emails_share_one_minute_even_after_provider_timeout(tmp_path, monkeypatch):
    from concurrent.futures import ThreadPoolExecutor

    monkeypatch.syspath_prepend(str(Path(__file__).parents[1] / "ops/bug-reports"))
    mail = import_module("reporter_mail")
    monkeypatch.setattr(mail.review, "DEFAULT_STATE", tmp_path)
    uptime = [100.0]
    attempts = []

    def advance(seconds):
        uptime[0] += seconds

    def provider(config, payload, key):
        attempts.append(uptime[0])
        advance(2)
        if len(attempts) == 1:
            raise TimeoutError("response lost")
        return key

    monkeypatch.setattr(mail.time, "clock_gettime", lambda _: uptime[0])
    monkeypatch.setattr(mail.time, "sleep", advance)
    monkeypatch.setattr(mail, "deliver", provider)
    with ThreadPoolExecutor(max_workers=3) as workers:
        deliveries = [workers.submit(mail.rate_limited_delivery, {}, {}, event)
                      for event in ("receipt-one", "question-two", "release-three")]
        assert sum(isinstance(result.exception(), TimeoutError) for result in deliveries) == 1
    assert attempts == [100, 162, 224]

@pytest.mark.parametrize("mime,extension", [("jpeg", "jpg"), ("png", "png")])
def test_receipt_attaches_submitted_image_and_identifies_reporter(monkeypatch, mime, extension):
    monkeypatch.syspath_prepend(str(Path(__file__).parents[1] / "ops/bug-reports"))
    mail = import_module("reporter_mail")
    row = {"id": "report-1", "created_at": "2026-07-04T18:00:00+00:00",
           "contact_email": "reporter@example.test", "user": {"display_name": "Alex"},
           "screenshot": f"data:image/{mime};base64,cGljdHVyZQ=="}
    text, attachments = mail.receipt_content(row, "My report")
    assert "Alex (reporter@example.test)" in text and "Report ID: report-1" in text
    assert attachments == [{"filename": f"submitted-screenshot.{extension}", "content": "cGljdHVyZQ=="}]
    assert attachments[0]["filename"] in text

def test_mailbox_commands_share_read_limit_across_connections(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).parents[1] / "ops/bug-reports"))
    inbox = import_module("report_inbox")
    monkeypatch.setattr(inbox.review, "DEFAULT_STATE", tmp_path)
    now = [100.0]
    calls = []

    def advance(seconds):
        now[0] += seconds

    def command(connection, name, *args):
        calls.append((name, now[0]))
        if name == "LIST":
            raise TimeoutError("response lost")
        return "OK", []

    monkeypatch.setattr(inbox.review.time, "clock_gettime", lambda _: now[0])
    monkeypatch.setattr(inbox.review.time, "sleep", advance)
    monkeypatch.setattr(inbox.imaplib.IMAP4_SSL, "_simple_command", command)
    first = object.__new__(inbox.ReportMailbox)
    second = object.__new__(inbox.ReportMailbox)
    with pytest.raises(TimeoutError):
        first._simple_command("LIST")
    second._simple_command("UID", "SEARCH")
    first._simple_command("UID", "FETCH")
    assert calls == [("LIST", 100), ("UID", 160), ("UID", 220)]


def test_backlog_alert_starts_at_61_and_rearms_at_60(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).parents[1] / "ops/bug-reports"))
    mail = import_module("reporter_mail")
    send = Mock(return_value="confirmed")
    monkeypatch.setattr(mail, "rate_limited_delivery", send)
    monkeypatch.setattr(mail, "pending_declines", lambda *_: ())
    queues = {"receipt": list(range(59)), "release": [59]}
    api = Mock()
    api.mail_queue.side_effect = queues.__getitem__
    for count, expected_alerts in ((60, 0), (61, 1), (65, 1), (60, 1), (61, 2)):
        queues["release"] = list(range(59, count))
        assert mail.check_queue(tmp_path, {}, api) == count
        assert send.call_count == expected_alerts
    assert send.call_args.args[1]["to"] == ["yoav.zibin@gmail.com"]
    assert send.call_args_list[0].args[2] != send.call_args_list[1].args[2]

def test_decline_notice_and_reporter_reply_are_independently_idempotent(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).parents[1] / "ops/bug-reports"))
    mail = import_module("reporter_mail")
    api = Mock()
    config = {"repository": "course", "branch": "main", "api_base": "https://example.test",
              "thread_id": "12345678-1234-1234-1234-123456789abc"}
    row = {"id": "abc", "reporter_user_id": "user", "user": {"id": "user", "is_guest": False,
           "linked_account_kinds": ["google"], "email": "alice@example.test"}, "automatic": False,
           "authorization": {"decision": "declined", "decided_at": "2026-12-01T12:00:00Z",
           "scope": mail.review.authorization_scope(config), "reporter_user_id": "user"},
           "created_at": "2026-12-01T10:00:00Z", "text": "Please change the rules."}
    api.get.return_value = row
    delivered = Mock(return_value="provider-id")
    monkeypatch.setattr(mail, "rate_limited_delivery", delivered)
    body = tmp_path / "response"
    body.write_text("We declined because this would change the rules for all players.")
    for _ in range(2):
        mail.send(tmp_path, config, api, "abc", "decline", body=body)
    assert delivered.call_count == 1
    payload = delivered.call_args.args[1]
    assert "Please reply" in payload["text"] and row["text"] in payload["text"]
    assert "headers" not in payload
    row["authorization"]["decision"] = "approved"
    body.write_text("Thank you for explaining which version you played.")
    for _ in range(2):
        mail.send(tmp_path, config, api, "abc", "reply", body=body, parent="<reply@example.test>")
    assert delivered.call_count == 2
    assert delivered.call_args.args[1]["headers"]["In-Reply-To"] == "<reply@example.test>"


def test_decision_update_requires_selected_account_and_current_decision(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).parents[1] / "ops/bug-reports"))
    mail = import_module("reporter_mail")
    api = Mock()
    row = {"id": "abc", "text": "My turn was skipped.", "reporter_user_id": "user",
           "user": {"id": "user", "is_guest": False, "linked_account_kinds": ["email"]},
           "automatic": False, "created_at": "2026-12-01T10:00:00Z",
           "updated_at": "2026-12-02T10:00:00Z", "workflow_stage": "handled"}
    api.get.return_value = row
    selected = {"reporter_user_id": "user", "address": "alice@example.test", "stage": "handled",
                "updated_at": row["updated_at"], "message": "The match history shows a draw penalty."}
    directory = tmp_path / "decision-updates"
    directory.mkdir()
    mail.review.save_json(directory / "abc.json", selected)
    delivery = Mock(return_value="confirmed")
    monkeypatch.setattr(mail, "rate_limited_delivery", delivery)
    row["workflow_stage"] = "unhandled"
    with pytest.raises(ValueError, match="changed report"):
        mail.send(tmp_path, {}, api, "abc", "decision-update")
    delivery.assert_not_called()
    row["workflow_stage"] = "handled"
    mail.send(tmp_path, {}, api, "abc", "decision-update")
    payload = delivery.call_args.args[1]
    assert payload["to"] == ["alice@example.test"]
    assert row["text"] in payload["text"] and selected["message"] in payload["text"]
    assert "Reply here" in payload["text"]
    assert list(mail.pending_decision_updates(tmp_path)) == []
    assert (tmp_path / "decline-conversations" / "abc.json").exists()


def test_owner_digest_replies_exclude_quotes_and_other_senders(monkeypatch):
    from email.message import EmailMessage

    monkeypatch.syspath_prepend(str(Path(__file__).parents[1] / "ops/bug-reports"))
    mail = import_module("approval_mail")
    subject = mail.PREFIX + "1234"
    message = EmailMessage()
    message["From"] = mail.OWNER
    message["To"] = mail.reporter_mail.SENDER
    message["Subject"] = "Re: " + subject
    message["Message-ID"] = "<owner-reply@example.test>"
    message["In-Reply-To"] = "<digest@example.test>"
    message.set_content("Approve 1.\n\nOn Friday, BuildPlay wrote:\n> approve all")
    assert mail.owner_reply(message, subject)["text"] == "Approve 1."
    assert mail.owner_reply(message, subject + "x") is None
    message.replace_header("From", "reporter@example.test")
    assert mail.owner_reply(message, subject) is None


def test_approval_digest_groups_all_pending_rows_and_skips_repeated_runs(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).parents[1] / "ops/bug-reports"))
    mail = import_module("approval_mail")
    config = {"repository": "course", "branch": "main", "api_base": "https://example.test",
              "thread_id": "12345678-1234-1234-1234-123456789abc"}
    pending = {str(i): {"report_id": str(i), "reporter_user_id": "user", "summary": f"Question {i}",
                        "reporter_name": "Player"} for i in range(18)}
    monkeypatch.setattr(mail, "questions", lambda *_: dict(pending))
    api = Mock()
    api.get.side_effect = lambda i: {"id": i, "status": "open", "reporter_user_id": "user", "user": {"id": "user"}}
    clock = Mock(return_value=10000)
    monkeypatch.setattr(mail.time, "time", clock)
    send = Mock(return_value="provider-id")
    monkeypatch.setattr(mail.reporter_mail, "rate_limited_delivery", send)
    for now, count in [(10000, 18), (13599, 0), (13600, 0), (17200, 0)]:
        clock.return_value = now
        assert mail.digest(tmp_path, tmp_path, config, api) == {"new_rows": count}
    assert send.call_count == 1
    for delivery in send.call_args_list:
        assert delivery.args[1]["to"] == ["yoav.zibin@gmail.com"]
        assert delivery.args[1]["reply_to"] == "admin@buildplay.fun"


def test_forwarded_approval_requires_an_intact_gmail_signature(monkeypatch):
    import base64
    from email import policy
    from email.message import EmailMessage

    import dkim
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa

    monkeypatch.syspath_prepend(str(Path(__file__).parents[1] / "ops/bug-reports"))
    mail = import_module("approval_mail")
    subject = mail.PREFIX + "test-digest"
    message = EmailMessage(policy=policy.SMTP)
    message["From"] = mail.OWNER
    message["To"] = mail.reporter_mail.SENDER
    message["Subject"] = "Re: " + subject
    message["Message-ID"] = "<reply@example.test>"
    message["In-Reply-To"] = "<digest@example.test>"
    message.set_content("Approve 1.")
    raw = message.as_bytes()
    key = rsa.generate_private_key(public_exponent=65537, key_size=1024)
    private = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.TraditionalOpenSSL,
                                serialization.NoEncryption())
    public = key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    verify = dkim.DKIM.verify
    monkeypatch.setattr(dkim.DKIM, "verify", lambda self, idx: verify(
        self, idx, dnsfunc=lambda *args, **kwargs: b"v=DKIM1; p=" + base64.b64encode(public)))
    signed = dkim.sign(raw, b"fixture", b"gmail.com", private, include_headers=message.keys()) + raw
    assert mail.signed_owner_reply(signed, subject)["text"] == "Approve 1."
    assert mail.signed_owner_reply(raw, subject) is None
    assert mail.signed_owner_reply(signed.replace(b"Approve 1.", b"Approve 2."), subject) is None
    assert mail.signed_owner_reply(b"Subject: Re: something else\r\n" + signed, subject) is None


def test_hourly_digest_groups_by_reporter_and_retries_once(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).parents[1] / "ops/bug-reports"))
    digest = import_module("report_digest")
    api = Mock()
    rows = {}
    manifest = {}
    for identifier, uid in [("one", "alice"), ("two", "alice"), ("three", "bob")]:
        rows[identifier] = {"id": identifier, "reporter_user_id": uid, "user": {"id": uid, "is_guest": False,
                            "linked_account_kinds": ["email"]}, "contact_email": uid + "@example.test",
                            "automatic": False, "workflow_stage": "awaiting_approval", "updated_at": "now",
                            "text": "<original " + identifier + ">", "screenshot": "data:image/png;base64,aW1hZ2U=",
                            "diagnostics": {"context": {"platform": "web", "userAgent": "Firefox/100.0"}}}
        manifest[identifier] = {"updated_at": "now", "reason": "Decision needed", "reply": "Investigated."}
    api.get.side_effect = rows.__getitem__
    send = Mock(return_value="sent")
    monkeypatch.setattr(digest.review, "configuration", lambda _: {})
    monkeypatch.setattr(digest.review, "BugAPI", lambda _: api)
    monkeypatch.setattr(digest.reporter_mail, "rate_limited_delivery", send)
    for _ in range(2):
        digest.run(tmp_path, "2026-12-11T17", manifest)
    assert send.call_count == 2
    alice = send.call_args_list[0].args[1]
    assert alice["to"] == ["alice@example.test"]
    assert "<original three>" not in alice["text"]
    assert alice["html"].count("<strong>Awaiting approval") == 2
    assert alice["html"].index("&lt;original one&gt;") < alice["html"].index("<strong>")
    assert "Browser: Firefox 100.0" in alice["text"]
    assert [a["filename"] for a in alice["attachments"] if a["filename"].endswith(".png")] == [
        "one-original.png", "two-original.png"]
