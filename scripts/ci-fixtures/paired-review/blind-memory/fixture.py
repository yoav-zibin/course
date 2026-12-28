"""Create only a private hosted diagnostic catalog from the exact stock import."""
import hashlib
import json
import os
import sys
from pathlib import Path
from runpy import run_path

TICTACTOE_SHA = "e3a051d9b4126a69c9de3ab3ac5e3198ed41ce4b344daaa3442dcd139e4702a2"
RULE_BEFORE = "  if(won)finish(s,seat);else if(s.board.every(v=>v!==-1))finish(s,-1);"
RULE_AFTER = """  if (won || s.board.every(v => v !== -1)) {
    s.total++;
    if (won) s.scores[seat]++;
    const final = s.total === 80;
    if (final) {
      const [first, second] = s.scores;
      finish(s, first === second ? -1 : first > second ? 0 : 1);
    } else {
      s.board = Array(9).fill(-1);
    }
  }"""


def main():
    if (os.environ.get("GITHUB_ACTIONS"), os.environ.get("RUNNER_ENVIRONMENT"),
            os.environ.get("BLIND_MEMORY_HOSTED_OPT_IN")) != (
            "true", "github-hosted", "aligned-hidden-v1"):
        raise ValueError("Synthetic hosted diagnostic only")
    from game_platform.agent_import import GameImport

    temp = Path(os.environ["RUNNER_TEMP"]).resolve(strict=True)
    source, output = map(Path, sys.argv[1:])
    source = source.resolve(strict=True)
    output = output.resolve()
    if not source.is_relative_to(temp) or not output.is_relative_to(temp):
        raise ValueError("Diagnostic fixture outside hosted scratch")
    original = source.read_bytes()
    if hashlib.sha256(original).hexdigest() != TICTACTOE_SHA:
        raise ValueError("Tic-tac-toe source mismatch")
    body = GameImport.model_validate_json(original)
    catalog = run_path("audit/submission-browser.py")["development_candidate"](body)["game"]
    if catalog["server_code"].count(RULE_BEFORE) != 1 or catalog["allowed_player_counts"] != [2]:
        raise ValueError("Original stock reducer or roster changed")
    catalog["server_code"] = catalog["server_code"].replace(RULE_BEFORE, RULE_AFTER)
    catalog.update(id="blind-memory-progress-tictactoe", all_state_public=False,
                   public_rules_state=False, pass_and_play_handoff=True,
                   supported_match_kinds=["pass_and_play"])
    # Keep the stock game schema and renderer. The actual hosted diagnostic
    # starts from the ordinary Pass and play control, never the walkthrough.
    with output.open("x", encoding="utf-8") as target:
        json.dump([catalog], target)


if __name__ == "__main__":
    main()
