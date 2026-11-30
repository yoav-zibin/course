"""Apply reviewed game diffs to exact public versions and prepare release traces."""
import argparse
import copy
import json
import re
import subprocess
import tempfile
from pathlib import Path
from urllib.request import urlopen

from game_platform.agent_import import GameImport
from game_platform.declarative_ui import client_document
from game_platform.game_traces import RESOLUTIONS
from game_platform.tools.publish_declarative_games import publication_configurations, play_trace

REPAIRS = Path(__file__).resolve().parents[1] / "games" / "repairs"


def load_repair(patch_name):
    return next(row for row in json.loads((REPAIRS / "chaos-audit.json").read_text())
                if row["patch"] == patch_name)


def update_fields(game, repair):
    spec = copy.deepcopy(game["declarative_ui"])
    with tempfile.TemporaryDirectory() as working_dir:
        directory = Path(working_dir)
        ui = directory / "ui.js"
        server = directory / "server.js"
        ui.write_text(spec["ui_code"].rstrip("\n") + "\n", encoding="utf-8")
        server_source = game["server_code"].rstrip("\n") + "\n"
        server.write_text(server_source, encoding="utf-8")
        subprocess.run(["patch", "--batch", "--fuzz=0", "-p1", "-i", str(REPAIRS / repair["patch"])],
                       cwd=working_dir, check=True, stdout=subprocess.DEVNULL)
        spec["ui_code"] = ui.read_text(encoding="utf-8")
        patched_server = server.read_text(encoding="utf-8")
    fields = {"declarative_ui": spec}
    if patched_server != server_source:
        fields["server_code"] = patched_server
    if strings := repair.get("strings"):
        (dictionary,) = re.findall(r"^const DICT = new Set\((\[[^\n]+\])\);$", game["server_code"], re.MULTILINE)
        marker = "__RULES_DICTIONARY__"
        if spec["ui_code"].count(marker) != 1:
            raise ValueError("Expected one rules dictionary placeholder")
        spec["ui_code"] = spec["ui_code"].replace(marker, json.dumps(json.loads(dictionary)))
        translations = copy.deepcopy(game["translations"])
        for locale, translation in translations.items():
            translation["client_strings"]["claim_rejected"] = strings[locale]
        spec["strings"]["claim_rejected"] = strings[game.get("language", "en")]
        fields["translations"] = translations
    return fields


def prepare(repair, out):
    url = f'https://buildplay.fun/games/{repair["id"]}/versions/{repair["version"]}'
    with urlopen(url, timeout=90) as response:
        game = json.load(response)
    fields = update_fields(game, repair)
    game.update(fields)
    game.pop("client_code", None)
    game["code"] = client_document(game["declarative_ui"])
    game["version"] += 1
    (out / "game-catalog.json").write_text(json.dumps([game], ensure_ascii=False), encoding="utf-8")


def record_traces(out):
    (game,) = json.loads((out / "game-catalog.json").read_text())
    body = GameImport.model_construct(
        server_code=game["server_code"], declarative_ui=game["declarative_ui"],
        allowed_player_counts=game["allowed_player_counts"],
        unit_tests={name + "_schema": schema for name, schema in game["game_schemas"].items()},
    )
    sessions = []
    for i, (mode, count, seat) in enumerate(publication_configurations(body)):
        trace, observations = play_trace(body, seed=903 + i, mode=mode,
                                         human_seat=seat, num_players=count)
        config = {"num_players": count, "resolution": RESOLUTIONS[i % len(RESOLUTIONS)]["label"],
                  "orientation": "vertical" if i % 2 == 0 else "horizontal", "human_player_index": seat}
        observation = (next(row for row in observations if row["player_index"] == seat)
                       if mode == "against_computers" else None)
        sessions.append({"mode": mode, "config": config, "trace": trace, "observation": observation})
        print(f'{game["name"]}: {mode} with {count} seats, {len(trace["moves"])} moves', flush=True)
    (out / "publication-traces.json").write_text(json.dumps(sessions, separators=(",", ":")), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("patch", help="Patch filename listed in games/repairs/chaos-audit.json")
    parser.add_argument("out", type=Path)
    parser.add_argument("--traces", action="store_true")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    if args.traces:
        record_traces(args.out)
    else:
        prepare(load_repair(args.patch), args.out)


if __name__ == "__main__":
    main()
