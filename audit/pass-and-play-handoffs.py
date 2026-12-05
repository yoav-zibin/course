"""Compare seated-player views of the same position in hidden-state games."""
import argparse
import hashlib
import json
from pathlib import Path
import time
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import urlopen

from game_platform.game_logic import GameLogic

BASE = "https://buildplay.fun"


def read(path):
    for attempt in range(7):
        try:
            with urlopen(BASE + path, timeout=45) as response:
                return json.load(response)
        except (URLError, TimeoutError):
            if attempt == 6:
                raise
            time.sleep(min(35, 5 * 2 ** attempt))


def hidden_games():
    cursor = None
    while True:
        query = {"limit": 100}
        if cursor:
            query["cursor"] = cursor
        page = read("/v2/games?" + urlencode(query))
        yield from (game for game in page["items"] if game["all_state_public"] is False)
        cursor = page["next_cursor"]
        if not cursor:
            return


def differences(game):
    code = game["server_code"]
    logic = GameLogic(code, game_schemas=game["game_schemas"], isolate_calls=False)
    use_random = logic.has("randomMove")
    fields = set()
    positions = 0
    for count in dict.fromkeys((min(game["allowed_player_counts"]), max(game["allowed_player_counts"]))):
        players = [{"id": f"p{i}", "display_name": f"Seat {i + 1}", "kind": "human",
                    "active": True, "max_loss": 0} for i in range(count)]
        for seed in (77, 913):
            context = {"players": players, "pot": 0, "move_count": 0}
            turn = logic.call("newMatch", ctx=context, seed=seed)
            for index in range(41):
                context["move_count"] = index
                views = [logic.call("viewFor", turn["state"], player["id"], ctx=context, seed=seed)
                         for player in players]
                positions += 1
                if views and any(view != views[0] for view in views[1:]):
                    if all(isinstance(view, dict) for view in views):
                        for key in set().union(*views):
                            if any(key not in view or key not in views[0] or view[key] != views[0][key]
                                   for view in views[1:]):
                                fields.add(key)
                    else:
                        fields.add("<view differs>")
                if not turn["turn"] or index == 40:
                    break
                actor = turn["turn"][0]
                action = logic.call("randomMove" if use_random else "computerMove",
                                    turn["state"], actor, ctx=context, seed=seed + index)
                turn = logic.call("applyMove", turn["state"], actor, action, ctx=context, seed=seed + index)
    return {"different_fields": sorted(fields), "positions_compared": positions}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--shard", type=int, required=True)
    parser.add_argument("--shards", type=int, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    games = sorted(hidden_games(), key=lambda item: item["id"])[args.shard::args.shards]
    rows = []
    for start in range(0, len(games), 12):
        batch = games[start:start + 12]
        refs = ",".join(f"{game['id']}@{game['version']}" for game in batch)
        for game in read("/games/versions?" + urlencode({"refs": refs})):
            report = {key: game[key] for key in ("id", "name", "version")}
            report["server_code_sha256"] = hashlib.sha256(game["server_code"].encode()).hexdigest()
            try:
                report.update(differences(game))
            except Exception as exc:
                report["error"] = type(exc).__name__
            rows.append(report)
        args.output.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n")
    if len(rows) != len(games):
        raise RuntimeError("The pinned catalog response omitted one or more games")
    print(f"Compared player views for {len(rows)} reviewed packages")


if __name__ == "__main__":
    main()
