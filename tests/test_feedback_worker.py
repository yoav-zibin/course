"""Recovery tests for the boundary between Astra, report writes and email delivery."""
import importlib
import json
from pathlib import Path
from unittest.mock import Mock

import pytest


@pytest.fixture
def worker(monkeypatch, tmp_path):
    monkeypatch.syspath_prepend(str(Path(__file__).parents[1] / "ops/bug-reports"))
    mod = importlib.import_module("feedback_worker")
    mod.queue.initialize(tmp_path)
    return mod


def test_restart_after_report_write_finishes_outbox_without_another_agent(worker, tmp_path, monkeypatch):
    identifier = "a" * 32
    with worker.queue.database(tmp_path) as db:
        worker.queue.enqueue(db, identifier, "one", "submission")
        worker.queue.enqueue(db, identifier, "one", "submission")
        job = db.execute("SELECT * FROM jobs").fetchone()
        result = {"state": "closed", "email": "We reviewed your example.", "next_steps": ""}
        prepared = {"result": result, "user": "account", "address": "player@example.org"}
        db.execute("UPDATE jobs SET prepared=?", (json.dumps(prepared),))
        job = db.execute("SELECT * FROM jobs").fetchone()
        assert db.execute("SELECT count(*) FROM jobs").fetchone()[0] == 1
    api = Mock()
    api.get.return_value = {"id": identifier, "feedback_run": job["run"]}
    monkeypatch.setattr(worker.review, "BugAPI", lambda *_: api)
    monkeypatch.setattr(worker.review, "complete_authorization", lambda *_: None)
    worker.process(tmp_path, {"reporter_mail": True}, job)
    api.request.assert_not_called()
    with worker.queue.database(tmp_path) as db:
        job = db.execute("SELECT * FROM jobs").fetchone()
        assert job["finished"] and job["delivered"] is None
        assert json.loads(job["delivery"])["address"] == "player@example.org"
        assert [r[0] for r in db.execute("SELECT kind FROM activity ORDER BY id")] == [
            "queued", "review started", "review completed"]


def test_stale_reply_is_requeued_for_new_state(worker, tmp_path, monkeypatch):
    with worker.queue.database(tmp_path) as db:
        worker.queue.enqueue(db, "a" * 32, "one", "reply", {"text": "It still happens"})
        db.execute("UPDATE jobs SET prepared=?", (json.dumps({"result": {"state": "pending_user"}, "expected": "old"}),))
        job = db.execute("SELECT * FROM jobs").fetchone()
    api = Mock()
    api.get.return_value = {"id": job["report"], "updated_at": "new"}
    monkeypatch.setattr(worker.review, "BugAPI", lambda *_: api)
    worker.process(tmp_path, {"reporter_mail": True}, job)
    api.request.assert_not_called()
    with worker.queue.database(tmp_path) as db:
        new = db.execute("SELECT * FROM jobs WHERE finished IS NULL").fetchone()
        assert new["report"] == job["report"] and new["input"] == job["input"]


def test_no_verified_closure_without_commit_or_email(worker):
    result = dict(state="verified", next_steps="", investigation="Inspected deployment.", score=4,
                  rationale="Affects players", changes_summary="Changed the view", email="", commit="")
    with pytest.raises(ValueError, match="message"):
        worker.checked_result(result, "player@example.org")
    with pytest.raises(ValueError, match="commit"):
        worker.checked_result(result, None)


def test_substantial_changes_require_owner_approval(worker):
    result = {"scope": "substantial", "state": "verified", "commit": "a" * 40, "changes_summary": "Changed behavior"}
    policy = {"authorization_required": True, "explicitly_authorized": False,
              "authorization_pending": False, "authorization_declined": False}
    with pytest.raises(ValueError, match="owner decision"):
        worker.verify_authority(result, policy)
    worker.verify_authority({**result, "state": "pending_owner", "changes_summary": "", "commit": ""}, policy)
    worker.verify_authority({**result, "scope": "routine"}, policy)


def test_reporter_update_threads_new_information_and_only_attaches_new_proof(worker, tmp_path, monkeypatch):
    lookup = Mock(return_value="<receipt@example.org>")
    monkeypatch.setattr(worker.report_inbox, "previous_outgoing", lookup)
    row = {"id": "one", "text": "Original submission", "mail_stage": "sent",
           "screenshot": "data:image/png;base64,b2xk", "diagnostics": {"platform": "web"}}
    update = {"address": "player@example.org", "state": "pending_user", "text": "Which button froze?"}
    payload = worker.reporter_update(tmp_path, row, update, "first")
    lookup.assert_called_once_with(tmp_path, "one", update["address"])
    assert payload["text"] == update["text"] and "html" not in payload and "attachments" not in payload
    assert payload["from"] == "BuildPlay <admin@buildplay.fun>" and "bcc" not in payload
    assert payload["subject"] == "Re: BuildPlay report one"
    assert payload["headers"] == {"In-Reply-To": "<receipt@example.org>", "References": "<receipt@example.org>"}

    update.update(parent="<reply@example.org>", state="verified", text="Close now dismisses the dialog.")
    proofs = tmp_path / "feedback-proofs"
    proofs.mkdir()
    (proofs / "second.png").write_bytes(b"new")
    payload = worker.reporter_update(tmp_path, row, update, "second")
    assert lookup.call_count == 1
    assert payload["headers"]["In-Reply-To"] == update["parent"]
    assert payload["text"] == update["text"]
    assert payload["attachments"] == [{"filename": "verified-fix.png", "content": "bmV3"}]


def test_thread_lookup_matches_exact_report_and_recipient(worker, tmp_path, monkeypatch):
    from unittest.mock import MagicMock

    inbox = worker.report_inbox
    (tmp_path / "mailbox.json").write_text("{}")
    monkeypatch.setattr(inbox, "OUTBOX_DATABASE", tmp_path / "outbox.db")
    connection = MagicMock()
    mail = connection.__enter__.return_value
    monkeypatch.setattr(inbox, "connect", lambda _: connection)
    monkeypatch.setattr(inbox, "report_folders", lambda _: ["All Mail"])
    monkeypatch.setattr(inbox, "matching", lambda *_: [b"1", b"2", b"3"])

    def fetch(command, uid, fields):
        assert command == "fetch" and "HEADER.FIELDS" in fields
        recipient = "other" if uid == b"3" else "player"
        report = "one-more" if uid == b"2" else "one"
        headers = (f"From: BuildPlay <admin@buildplay.fun>\r\nTo: {recipient}@example.org\r\n"
                   f"Subject: Re: BuildPlay report {report}\r\nMessage-ID: <{uid.decode()}@example.org>\r\n\r\n")
        return "OK", [(b"", headers.encode())]

    mail.uid.side_effect = fetch
    assert inbox.previous_outgoing(tmp_path, "one", "player@example.org") == "<1@example.org>"


def test_confirmation_finishes_reply_without_reclosing_report(worker, tmp_path, monkeypatch):
    result = dict(state="acknowledged", scope="no_change", email="", changes_summary="", next_steps="",
                  investigation="The reporter confirmed receipt.", rationale="Delivery confirmation only.",
                  commit="", score=0)
    with pytest.raises(ValueError, match="handled report"):
        worker.checked_result(result, "player@example.org")
    worker.checked_result(result, "player@example.org", handled_reply=True)
    identifier = "a" * 32
    api = Mock()
    api.get.return_value = {"id": identifier, "updated_at": "v1", "status": "handled"}
    monkeypatch.setattr(worker.review, "BugAPI", lambda *_: api)
    with worker.queue.database(tmp_path) as db:
        worker.queue.enqueue(db, identifier, "confirmation", "reply")
        db.execute("UPDATE jobs SET prepared=?", (json.dumps({"result": result, "expected": "v1"}),))
        job = db.execute("SELECT * FROM jobs").fetchone()
    worker.process(tmp_path, {}, job)
    api.request.assert_not_called()
    with worker.queue.database(tmp_path) as db:
        finished = db.execute("SELECT finished,delivery FROM jobs").fetchone()
        assert finished["finished"] and finished["delivery"] is None


def test_only_questions_and_final_outcomes_reach_the_reporter(worker, tmp_path, monkeypatch):
    identifier = "b" * 32
    revision = "c" * 40
    api = Mock()
    monkeypatch.setattr(worker.review, "BugAPI", lambda *_: api)
    monkeypatch.setattr(worker.review, "complete_authorization", lambda *_: None)
    for index, (outcome, status, email) in enumerate([
        ("pending", "open", "We are investigating."),
        ("pending_verification", "handling", "The patch is on TestFlight."),
        ("verified", "handling", "We fixed the leaderboard and verified the live website."),
        ("verified", "handled", "We checked the same release again."),
    ]):
        with worker.queue.database(tmp_path) as db:
            worker.queue.enqueue(db, identifier, str(index), "audit" if index == 3 else "followup")
            job = db.execute("SELECT * FROM jobs WHERE event=?", (str(index),)).fetchone()
            result = {"state": outcome, "email": email, "commit": revision if index else "",
                      "next_steps": "Check the live website." if index < 2 else "",
                      "investigation": "Checked the leaderboard.", "score": 4,
                      "rationale": "Clearer scoring.", "changes_summary": "Explained scoring."}
            saved = {"result": result, "status": status, "expected": str(index),
                     "user": "user", "address": "player@example.org"}
            db.execute("UPDATE jobs SET prepared=? WHERE seq=?", (json.dumps(saved), job["seq"]))
            job = db.execute("SELECT * FROM jobs WHERE seq=?", (job["seq"],)).fetchone()
        api.get.return_value = {"id": identifier, "updated_at": str(index)}
        api.request.return_value = {"id": identifier, "feedback_run": job["run"], "updated_at": str(index + 1)}
        worker.process(tmp_path, {"reporter_mail": True}, job)
        resolution = api.request.call_args.kwargs["body"]["resolution"]
        assert result["investigation"] in resolution
        assert (email in resolution) == (index == 2)

    with worker.queue.database(tmp_path) as db:
        deliveries = [json.loads(r[0]) for r in db.execute("SELECT delivery FROM jobs WHERE delivery IS NOT NULL")]
        assert [d["state"] for d in deliveries] == ["verified"]
        assert db.execute("SELECT count(*) FROM jobs WHERE event LIKE 'follow:%'").fetchone()[0] == 2
    question = {"result": {"state": "pending_user", "email": "Which browser shows the issue?"}}
    assert worker.reporter_message(tmp_path, job, question) == question["result"]["email"]


def test_pending_followups_back_off_after_legacy_job(worker, tmp_path, monkeypatch):
    identifier = "d" * 32
    api = Mock()
    monkeypatch.setattr(worker.review, "BugAPI", lambda *_: api)
    with worker.queue.database(tmp_path) as db:
        worker.queue.enqueue(db, identifier, "legacy", "followup", {"version": "one"})
        job = db.execute("SELECT * FROM jobs").fetchone()
    monkeypatch.setattr(worker.queue.time, "time", lambda: 1000)
    for expected_delay in (600, 1200):
        with worker.queue.database(tmp_path) as db:
            saved = {"result": {"state": "pending"}, "address": None}
            db.execute("UPDATE jobs SET prepared=? WHERE seq=?", (json.dumps(saved), job["seq"]))
            job = db.execute("SELECT * FROM jobs WHERE seq=?", (job["seq"],)).fetchone()
        api.get.return_value = {"id": identifier, "updated_at": "one", "feedback_run": job["run"]}
        worker.process(tmp_path, {}, job)
        with worker.queue.database(tmp_path) as db:
            job = db.execute("SELECT * FROM jobs WHERE finished IS NULL").fetchone()
            assert json.loads(job["input"])["pending_delay"] == expected_delay
            assert job["due"] == 1000 + expected_delay
