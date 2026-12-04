"""Publish the reviewed four-player chess presentation update once per deploy."""
from __future__ import annotations

import argparse
import json
import os
import secrets
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qsl, quote, urlencode
from urllib.request import Request, urlopen

from game_platform.agent_import import GameImport
from game_platform.tools import publish_declarative_games as flow

BASE_URL = "https://buildplay.fun"
GAME_ID = "9ec4c247-3a06-4099-a529-7912e53f31fa"
KIND = "four_player_chess"
ASSET_IDS = {
    f"four_{seat}_{piece}"
    for seat in range(4)
    for piece in ("pawn", "knight", "bishop", "rook", "queen", "king")
}


def api_request(path: str, payload: dict | None = None, *, method: str | None = None) -> dict:
    raw = None if payload is None else json.dumps(payload, ensure_ascii=False).encode()
    req = Request(BASE_URL + path, data=raw, method=method,
                  headers={"Content-Type": "application/json"})
    try:
        with urlopen(req, timeout=210) as response:
            return json.load(response)
    except HTTPError as exc:
        status = f"HTTP {exc.code}" if isinstance(exc, HTTPError) else "network or response error"
        route = path.split("?", 1)[0]
        detail = exc.read().decode(errors="replace")[:3000]
        credentials = [value for key, value in parse_qsl(path.partition("?")[2])
                       if key in {"secret", "game_addition_request_id_and_secret"}]
        def collect(value):
            if isinstance(value, dict):
                for key, item in value.items():
                    if key in {"secret", "game_addition_request_id_and_secret"} and isinstance(item, str):
                        credentials.append(item)
                    else:
                        collect(item)
            elif isinstance(value, list):
                for item in value:
                    collect(item)
        collect(payload)
        for credential in credentials:
            detail = detail.replace(credential, "[redacted]")
        raise RuntimeError(f"Production API request failed: {route} ({status}): {detail}") from None
    except (URLError, TimeoutError, ValueError):
        route = path.split("?", 1)[0]
        raise RuntimeError(f"Production API request failed: {route} (network or response error)") from None


def has_piece_update(game: dict) -> bool:
    ui = game.get("declarative_ui") or {}
    assets = ui.get("assets") or {}
    piece_types = ui.get("piece_types") or {}
    return (
        ASSET_IDS <= assets.keys()
        and all(piece_types.get(f"seat_{seat}", {}).get("shape") == "image"
                for seat in range(4))
        and "getLastMoveAnimations" in ui.get("ui_code", "")
    )


def require_expected_game(game: dict) -> None:
    if (game.get("id") != GAME_ID or game.get("deleted") or not game.get("published")
            or game.get("renderer_type") != "declarative"
            or game.get("allowed_player_counts") != [4]
            or game.get("name", "").casefold() not in {
                "4 player chess", "4 player chess (declarative)"
            }):
        raise RuntimeError("The production game no longer matches the reviewed four-player chess target")


def candidate_package(source: dict, game: dict, secret: str) -> dict:
    """Prepare full test inputs while retaining the live game's current metadata and rules."""
    package = dict(source)
    package.update({
        "game_id": GAME_ID,
        "game_addition_request_id_and_secret": secret,
        "name": game["name"],
        "description": game["description"],
        "alternative_names": game.get("alternative_names", []),
        "hidden_alternative_names": game.get("hidden_alternative_names", []),
        "allowed_player_counts": game["allowed_player_counts"],
        "allows_leave_mid_match": game["allows_leave_mid_match"],
        "allows_join_mid_match": game["allows_join_mid_match"],
        "all_state_public": game.get("all_state_public", False),
        "server_code": game["server_code"],
        "rules": game.get("game_logic_rules") or source["rules"],
        "ui_instructions": game.get("game_ui_rules") or source["ui_instructions"],
    })
    if game.get("category"):
        package["category"] = game["category"]
    else:
        package.pop("category", None)

    schemas = game.get("game_schemas") or {}
    for key in ("state", "move", "view"):
        if key in schemas:
            package["unit_tests"][key + "_schema"] = schemas[key]

    live_translations = game.get("translations")
    if isinstance(live_translations, dict):
        merged = {}
        for locale, template in package.get("translations", {}).items():
            live = live_translations.get(locale)
            translated = dict(template)
            if isinstance(live, dict):
                for field in ("display_name", "short_description", "game_logic_rules", "game_ui_rules"):
                    if isinstance(live.get(field), str) and live[field]:
                        translated[field] = live[field]
            # Keep the new, exact string-key coverage required by this UI package.
            merged[locale] = translated
        if set(merged) == set(package.get("translations", {})):
            package["translations"] = merged

    tutorial = dict(package.get("tutorial", {}))
    if game.get("tutorial_text"):
        tutorial["text"] = game["tutorial_text"]
    if game.get("tutorial_html"):
        tutorial["html"] = game["tutorial_html"]
    package["tutorial"] = tutorial

    cover_url = game.get("cover_url")
    if cover_url:
        try:
            with urlopen(BASE_URL + cover_url, timeout=60) as response:
                cover_svg = response.read(1_000_001).decode("utf-8")
        except (HTTPError, URLError, TimeoutError, UnicodeDecodeError):
            raise RuntimeError("Could not preserve the existing four-player chess cover") from None
        if len(cover_svg.encode("utf-8")) > 1_000_000 or "<svg" not in cover_svg[:1000]:
            raise RuntimeError("The existing four-player chess cover is not a valid SVG")
        package["images"][0] = {"caption": "Cover", "svg": cover_svg}
    return package


def record_complete_flow(secret: str, submission_id: str, body: GameImport) -> None:
    common = {"secret": secret, "submission_id": submission_id}
    checked = api_request("/game-test/server-check", common, method="POST")
    if not checked.get("passed"):
        raise RuntimeError("Four-player chess server checks did not pass")

    configurations = flow.publication_configurations(body)
    for index, (mode, count, seat) in enumerate(configurations):
        observation = None
        for attempt in range(6):
            trace, observations = flow.play_trace(
                body, seed=903 + index + 1009 * attempt, mode=mode,
                human_seat=seat, num_players=count,
            )
            if mode != "against_computers":
                break
            observation = next((row for row in observations
                                if row["player_index"] == seat), None)
            if observation is not None:
                break
        else:
            raise RuntimeError("Could not find a computer-match trace for every required seat")

        config = {
            "num_players": len(trace["players"]),
            "resolution": flow.RESOLUTIONS[index % len(flow.RESOLUTIONS)]["label"],
            "orientation": "vertical" if index % 2 == 0 else "horizontal",
            "human_player_index": seat,
        }
        record = {
            **common,
            "mode": mode,
            "config": config,
            "session_id": f"release-{KIND}-{secrets.token_hex(8)}",
        }
        verified = api_request("/game-test/verify-match", {**record, **trace}, method="POST")
        if not verified.get("verified"):
            raise RuntimeError("A four-player chess protocol playthrough failed verification")
        if observation is not None:
            api_request("/game-test/moves", {**record, **observation}, method="POST")

    query = urlencode(common)
    status = api_request("/game-test/status?" + query)
    if not status.get("steps", {}).get("complete"):
        raise RuntimeError("Four-player chess presentation tests did not complete")


def publish(config_path: Path, marker: Path) -> None:
    config = json.loads(config_path.read_text())
    secret = config.get("master_password")
    if not isinstance(secret, str) or not secret:
        raise RuntimeError("Production publication credentials are not configured")

    current = api_request(f"/games/{quote(GAME_ID, safe='')}")
    require_expected_game(current)
    if has_piece_update(current):
        marker.parent.mkdir(parents=True, exist_ok=True)
        marker.write_text(f"{GAME_ID} {current['version']}\n")
        os.chmod(marker, 0o600)
        print(f"Four-player chess piece update already live at v{current['version']}.", flush=True)
        return

    repository = Path(__file__).resolve().parents[1]
    source = json.loads((repository / "games" / "declarative" / f"{KIND}.json").read_text())
    package = candidate_package(source, current, secret)
    body = GameImport.model_validate(package)
    new_ui = body.declarative_ui
    submission = api_request(
        "/game-test/submissions",
        {"secret": secret, "game_name": body.name, "body": body.model_dump()},
        method="POST",
    )
    submission_id = submission.get("submission_id")
    if not isinstance(submission_id, str) or not submission_id:
        raise RuntimeError("The production API did not record the four-player chess test candidate")

    submission_path = "/game-test/submission?" + urlencode({
        "secret": secret, "submission_id": submission_id,
    })
    submitted = api_request(submission_path)
    body = GameImport.model_validate(submitted["body"])
    record_complete_flow(secret, submission_id, body)

    updated = api_request(
        f"/games/{quote(GAME_ID, safe='')}",
        {"game_addition_request_id_and_secret": secret, "declarative_ui": new_ui},
        method="PATCH",
    )
    require_expected_game(updated)
    if not has_piece_update(updated):
        raise RuntimeError("The production API did not return the new chess artwork and movement animation")

    marker.parent.mkdir(parents=True, exist_ok=True)
    marker.write_text(f"{GAME_ID} {updated['version']}\n")
    os.chmod(marker, 0o600)
    print(f"Verified four-player chess piece update live at v{updated['version']}.", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--marker", type=Path, default=Path(
        "/opt/game-platform/release-state/four-player-chess-piece-animation-v1"))
    args = parser.parse_args()
    publish(args.config, args.marker)


if __name__ == "__main__":
    main()
