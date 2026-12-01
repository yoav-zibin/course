"""Prepare and publish the versioned catalog's rules-reported match outcomes.

Each entry names the exact public source reviewed for this change. Queue an
edit through the normal browser audit, then apply the same server_code PATCH
after it passes. Run 'check' on CI to exercise the candidate rules.
"""

import argparse
import hashlib
import json
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "games" / "repairs" / "match-outcomes.json"
MARKER = "// Report the game's outcome independently of its token settlement."

# Each expression selects winning players from the game's terminal rules state.
# Passing several leaders to tied() reports a competitive tie. Calling win()
# directly supports team or cooperative victories.
RULES = {
    "winner": "return single(state.winner);",
    "tied-leaders": "return tied(state.winners);",
    "team-winners": "return win(state.winners);",
    "alternating-team": "return team(state.winnerTeam);",
    "alternating-team-winner": "return team(state.winner == null ? null : state.winner % 2);",
    "winners-function": "return tied(winnersOf(state));",
    "battleship": "return single(state.winnerIdx);",
    "beacon": "return state.result === 'caught' ? win(roster.map(p => p.id)) : {kind: 'loss'};",
    "blackjack": "return tied(leaders(state.chips, Math.max));",
    "bulls-and-cows": "return state.winner === -1 && roster.length === 1 ? {kind: 'loss'} : single(state.winner);",
    "casino-war": "return single(state.playerWins === state.dealerWins ? null : state.playerWins > state.dealerWins ? 0 : 1);",
    "clue": "return state.winKind === 'rounds' ? tied(state.winners) : win(state.winners);",
    "codenames": "return win(roster.flatMap((_, i) => teamOf(i, roster.length) === state.winner ? [i] : []));",
    "elder-sign": "return state.result === 'won' ? win(roster.map(p => p.id)) : {kind: 'loss'};",
    "finished": "return {kind: 'finished'};",
    "hearts": "return tied(leaders(state.taken, Math.min));",
    "landlord": "return win(roster.flatMap((_, i) => (i === state.landlord) === (state.winner === state.landlord) ? [i] : []));",
    "nine-stars": "return single(game.winnerOf(state.cells));",
    "old-maid": "return state.loser == null ? {kind: 'finished'} : win(roster.flatMap((_, i) => i !== state.loser ? [i] : []));",
    "pedro": "return state.winners.length === roster.length ? {kind: 'draw'} : win(state.winners);",
    "rummy": "return single(state.matchWinner);",
    "spades": "return tied(leaders(state.tricksWon, Math.max));",
    "spirit-island": "return totalInvaders(state) === 0 ? win(roster.map(p => p.id)) : {kind: 'loss'};",
    "texas-42": "return win(roster.filter(p => teamOf(ctx, p.id) === teamOf(ctx, state.winner)).map(p => p.id));",
    "the-crew": "return state.success ? win(roster.map(p => p.id)) : {kind: 'loss'};",
    "ticket-to-ride": "return tied(winnersOfScores(finalScores(state)));",
}

HELPERS = {
    "win": """    const win = winners => {
      const ids = winners.map(winner => {
        const player = Number.isInteger(winner) ? roster[winner] : roster.find(p => p.id === winner);
        if (!player) throw new Error('Match winner must be a roster player');
        return player.id;
      });
      return ids.length ? {kind: 'win', winner_ids: ids} : {kind: 'draw'};
    };""",
    "single": """    const single = winner => winner == null || winner === -1 || winner === 'draw'
      ? {kind: 'draw'} : win([winner]);""",
    "tied": """    const tied = winners => winners.length === 1 ? win(winners) : {kind: 'draw'};""",
    "team": """    const team = winner => winner == null ? {kind: 'draw'}
      : win(roster.flatMap((_, i) => i % 2 === winner ? [i] : []));""",
    "leaders": """    const leaders = (scores, best) => {
      const target = best(...scores);
      return scores.flatMap((score, i) => score === target ? [i] : []);
    };""",
}


def report_outcome(code, recipe):
    rule = RULES[recipe]
    required = [name for name in HELPERS if f"{name}(" in rule]
    if any(name in required for name in ("single", "tied", "team")) and "win" not in required:
        required.insert(0, "win")
    helpers = "\n".join(HELPERS[name] for name in required)
    roster = "    const roster = ctx.players;\n" if helpers else ""
    return code.rstrip() + f"""

{MARKER}
{{
  function matchOutcomeFromRules(state, ctx) {{
{roster}{helpers + chr(10) if helpers else ''}    {rule}
  }}
  const applyMove = game.applyMove;
  game.applyMove = function (state, playerId, move, ctx) {{
    const result = applyMove.call(this, state, playerId, move, ctx);
    if (result.turn !== null || result.outcome !== undefined) return result;
    return {{ ...result, outcome: matchOutcomeFromRules(result.state, ctx) }};
  }};
}}
"""


def request(base, path, method="GET", body=None):
    headers = {"Content-Type": "application/json"} if body is not None else {}
    query = Request(base + path, method=method, headers=headers,
                    data=json.dumps(body).encode() if body is not None else None)
    try:
        with urlopen(query, timeout=180) as response:
            return json.load(response)
    except HTTPError as error:
        # Keep credentials out of messages, including validation details.
        detail = json.load(error).get("detail")
        credential = body.get("game_addition_request_id_and_secret") if body else None
        if isinstance(detail, str) and credential:
            detail = detail.replace(credential, "[credential]")
        if not isinstance(detail, str):
            detail = "Request rejected"
        raise ValueError(f"HTTP {error.code}: {detail}") from None


def candidate(base, entry):
    path = f"/games/{entry['id']}"
    game = request(base, path + f"/versions/{entry['version']}")
    digest = hashlib.sha256(game["server_code"].encode()).hexdigest()
    if digest != entry["sha256"]:
        raise ValueError("pinned game source changed")
    return game, report_outcome(game["server_code"], entry["recipe"])


def publish(base, entry, mode, credential):
    game, code = candidate(base, entry)
    path = f"/games/{entry['id']}"
    current = request(base, path)
    if current["server_code"] == code:
        return "published"
    if current["version"] != game["version"]:
        raise ValueError(f"current version is {current['version']}; review its source before updating")
    body = {"game_addition_request_id_and_secret": credential, "server_code": code}
    if mode == "queue":
        reply = request(base, f"/game-test/browser-audit/edits/{entry['id']}", "POST", body)
        return reply["browser_audit"]["state"]
    reply = request(base, path, "PATCH", body)
    if reply["id"] != entry["id"] or reply["server_code"] != code:
        raise ValueError("published source did not match the candidate")
    return f"published v{reply['version']}"


def check(base, entry):
    from game_platform.game_testing import test_server_code
    from game_platform.models import GameRules

    game, code = candidate(base, entry)

    def observe(function, args, result):
        if function == "applyMove" and result["turn"] is None and "outcome" not in result:
            raise ValueError("terminal move did not report an outcome")

    report = test_server_code(
        code, game_schemas=game["game_schemas"], game_id=game["id"],
        rules=GameRules(allowed_player_counts=tuple(game["allowed_player_counts"]),
                        allows_join_mid_match=False, allows_leave_mid_match=False),
        max_walks=6, budget_seconds=12, first_walk_budget_seconds=30, run_seed=271828,
        sample_observer=observe,
    )
    if not report.passed:
        raise ValueError("; ".join(f"{failure.function}: {failure.message}" for failure in report.failures))
    if not report.terminal_states:
        raise ValueError("validation walks did not reach a finished state")
    return f"{report.walks_completed} walks, {report.terminal_states} finished states"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("check", "queue", "publish"))
    parser.add_argument("--base-url", default="https://buildplay.fun")
    parser.add_argument("--secret-file", type=Path)
    parser.add_argument("--game", action="append", help="Only process the named game or ID")
    parser.add_argument("--shard", default=0, type=int)
    parser.add_argument("--shards", default=1, type=int)
    args = parser.parse_args()
    if not 0 <= args.shard < args.shards:
        parser.error("shard must be between zero and shards minus one")
    credential = None
    if args.mode != "check":
        if args.secret_file is None:
            parser.error("publication modes require --secret-file")
        credential = json.loads(args.secret_file.read_text()).get("master_password")
        if not credential:
            parser.error("secret file must contain a nonempty master_password")
    catalog = json.loads(CATALOG.read_text())
    entries = [e for e in catalog if not args.game or e["name"] in args.game or e["id"] in args.game]
    if not entries:
        parser.error("no games matched")
    failed = 0
    for entry in entries[args.shard::args.shards]:
        try:
            result = (check(args.base_url, entry) if args.mode == "check"
                      else publish(args.base_url, entry, args.mode, credential))
        except (OSError, ValueError) as error:
            failed += 1
            result = str(error)
        print(f"{entry['name']}: {result}", flush=True)
    return int(failed > 0)


if __name__ == "__main__":
    sys.exit(main())
