"""Private submission credentials never reach the disposable browser candidate."""
import json
from pathlib import Path
import runpy

from game_platform.agent_import import GameImport


def test_development_chaos_candidate_excludes_submission_credential():
    repo = Path(__file__).resolve().parents[1]
    payload = json.loads((repo / 'examples/agent-game.json').read_text())
    credential = 'private-development-credential-never-in-browser'
    payload['game_addition_request_id_and_secret'] = credential
    body = GameImport.model_validate(payload)
    builder = runpy.run_path(str(repo / 'audit/submission-browser.py'))['development_candidate']

    candidate = builder(body)

    assert credential not in json.dumps(candidate)
    assert 'game_addition_request_id_and_secret' not in candidate['game']
    assert candidate['game']['server_code'] == body.server_code
    assert candidate['game']['declarative_ui'] == body.declarative_ui
    assert candidate['game']['allowed_player_counts'] == body.allowed_player_counts
