"""Rolling account budgets, durable attempts and confirmation across restarts."""
import json
from concurrent.futures import ThreadPoolExecutor

from game_platform import outbound_mail as mail


def test_duplicate_requests_and_alerts_obey_both_rolling_limits(tmp_path, monkeypatch):
    clock = [200000.0]
    monkeypatch.setattr(mail.time, "time", lambda: clock[0])
    box = mail.Outbox(tmp_path / "db")
    payload = {"to": ["player@example.org"], "subject": "Feedback", "text": "Fixed"}
    with ThreadPoolExecutor(4) as pool:
        ids = list(pool.map(lambda _: box.enqueue("test", payload, "same")["id"], range(8)))
    assert len(set(ids)) == 1
    for n in range(14):
        box.enqueue("feedback", payload, str(n))
    sent = []
    for _ in range(10):
        job = box.claim(clock[0])
        sent.append(job["reason"])
        box.complete(job, json.loads(job["remaining"]), {}, "Gmail accepted")
    assert sent[0] == "Gmail capacity warning" and box.claim(clock[0]+59) is None
    clock[0] += 61
    with box.transaction() as db:
        db.executemany("INSERT INTO external_sent VALUES(?,?)", [(str(i), clock[0]-600) for i in range(439)])
    job = box.claim(clock[0])
    assert job["reason"] == "Gmail capacity warning"
    box.complete(job, [mail.OWNER], {}, "Gmail accepted")
    assert box.claim(clock[0]) is None
    assert box.claim(clock[0]+86401)


def test_restart_preserves_ambiguous_send_and_retries_pre_data_failure(tmp_path):
    box = mail.Outbox(tmp_path / "db")
    payload = {"to": ["a@example.org"], "subject": "Report", "text": "Details"}
    for key in ("a", "b"):
        box.enqueue("report", payload, key)
    a = box.claim(mail.time.time())
    b = box.claim(mail.time.time())
    box.before_data(b, ["a@example.org"], {})
    box.interrupted()
    with box.transaction() as db:
        assert db.execute("SELECT status FROM messages WHERE id=?", (a["id"],)).fetchone()[0] == "queued"
        assert db.execute("SELECT status FROM messages WHERE id=?", (b["id"],)).fetchone()[0] == "uncertain"


def test_partial_delivery_retries_only_transient_recipients(tmp_path):
    box = mail.Outbox(tmp_path / "db")
    recipients = ["a@example.org", "b@example.org", "c@example.org"]
    box.enqueue("report", {"to": recipients, "subject": "Reply", "text": "Fixed"}, "key")
    job = box.claim(mail.time.time())
    box.complete(job, recipients[:1], {recipients[1]: 450, recipients[2]: 550}, "SMTP results", retry=True)
    retry = box.claim(mail.time.time()+11)
    assert json.loads(retry["remaining"]) == recipients[1:2]
    box.complete(retry, recipients[1:2], {}, "Gmail accepted")
    with box.transaction() as db:
        row = db.execute("SELECT * FROM mail_history").fetchone()
        assert row["status"] == "partial" and row["attempt_count"] == 2
        assert json.loads(row["rejected"]) == recipients[2:]


def test_credential_expires_and_audit_body_is_redacted(tmp_path):
    box = mail.Outbox(tmp_path / "db")
    box.enqueue("Login code", {"to": ["a@example.org"], "subject": "Login", "text": "code is 123456"}, "a", 600)
    assert box.claim(mail.time.time()+601) is None
    with box.transaction() as db:
        row = db.execute("SELECT * FROM mail_history").fetchone()
        assert row["status"] == "expired" and "123456" not in row["payload"]
        assert row["attempt_count"] == 0


def test_report_sender_and_envelope_with_pre_upgrade_requests(tmp_path):
    box = mail.Outbox(tmp_path / "db")
    payload = {"to": ["player@example.org"], "bcc": [mail.REPORT_ADDRESS],
               "subject": "BuildPlay report", "text": "Update"}
    key = "feedback/report/test/receipt"
    with box.transaction() as db:
        old = box.insert(db, "Receipt", {**payload, "from": f"BuildPlay <{mail.ACCOUNT}>"},
                         key, None, 1, 5)
        db.execute("UPDATE messages SET status='sent' WHERE id=?", (old["id"],))
    assert box.enqueue("Receipt", payload, key) == {"id": old["id"], "status": "sent"}
    box.enqueue("Feedback update", payload, "feedback/next")
    job = box.claim(mail.time.time())
    stored = json.loads(job["payload"])
    message = mail.mime(stored, job["message_id"])
    assert str(message["From"]) == f"BuildPlay <{mail.REPORT_ADDRESS}>"
    assert "bcc" not in stored and "Bcc" not in message
    assert json.loads(job["remaining"]) == payload["to"]


def test_resend_transport_failure_retries_without_gmail(tmp_path, monkeypatch):
    from unittest.mock import MagicMock

    box = mail.Outbox(tmp_path / "db")
    box.enqueue("Login code", {"to": ["login@example.org"], "subject": "Login", "text": "Code"}, "login")
    payload = {"to": ["reporter@example.org"], "subject": "BuildPlay report " + "a" * 32, "text": "Receipt"}
    box.enqueue("Feedback receipt", payload, "feedback/report/test/receipt")
    key = tmp_path / "resend-key"
    key.write_text("test-key")
    gmail = MagicMock()
    monkeypatch.setattr(mail.smtplib, "SMTP_SSL", gmail)
    client = MagicMock()
    smtp = client.return_value.__enter__.return_value
    smtp.mail.return_value = smtp.rcpt.return_value = (250, b"OK")
    smtp.data.side_effect = [(451, b"Try later"), (250, b"OK")]
    monkeypatch.setattr(mail.smtplib, "SMTP", client)

    first = box.claim(mail.time.time(), gmail_ready=False)
    mail.send_one(box, first, None, key)
    second = box.claim(mail.time.time()+11, gmail_ready=False)
    assert second["id"] == first["id"] and second["provider"] == "resend"
    mail.send_one(box, second, None, key)
    gmail.assert_not_called()
    assert client.call_args.args == ("smtp.resend.com", 587)
    smtp.starttls.assert_called()
    smtp.login.assert_called_with("resend", "test-key")
    smtp.mail.assert_called_with(mail.REPORT_ADDRESS)
    msg = mail.BytesParser(policy=mail.policy.default).parsebytes(smtp.data.call_args.args[0])
    assert str(msg["From"]) == mail.REPORT_FROM and msg["Reply-To"] == mail.REPORT_ADDRESS
    assert msg["References"] == msg["Message-ID"]
    with box.transaction() as db:
        assert box.usage(db, 0) == 0
        assert db.execute("SELECT status FROM messages WHERE id=?", (first["id"],)).fetchone()[0] == "sent"
