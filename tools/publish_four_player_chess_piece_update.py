"""Publish the reviewed four-player chess logic and presentation once per deploy."""
from __future__ import annotations

import argparse
import copy
import json
import os
import secrets
import subprocess
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qsl, quote, urlencode
from urllib.request import Request, urlopen

from game_platform.agent_import import GameImport
from game_platform.tools import publish_declarative_games as flow

BASE_URL = "https://buildplay.fun"
GAME_ID = "9ec4c247-3a06-4099-a529-7912e53f31fa"
KIND = "four_player_chess"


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


def matches_source(game: dict, source: dict) -> bool:
    """Return true only when the production game has this exact reviewed revision."""
    return (
        game.get("server_code") == source.get("server_code")
        and game.get("declarative_ui") == source.get("declarative_ui")
        and game.get("description") == source.get("description")
        and game.get("game_logic_rules") == source.get("rules")
        and game.get("game_ui_rules") == source.get("ui_instructions")
    )


def require_expected_game(game: dict) -> None:
    if (game.get("id") != GAME_ID or game.get("deleted") or not game.get("published")
            or game.get("renderer_type") != "declarative"
            or game.get("allowed_player_counts") != [4]
            or game.get("name", "").casefold() not in {
                "4 player chess", "4 player chess (declarative)"
            }):
        raise RuntimeError("The production game no longer matches the reviewed four-player chess target")


def read_live_package(config_path: Path):
    """Read the exact published package from its production Firestore namespace."""
    from game_platform.firestore_logging import LoggedFirestoreClient
    from game_platform.config import load_config
    from game_platform.query_store import QueryStore

    config = load_config(config_path)
    if not config.firestore.enabled:
        raise RuntimeError("Production Firestore is not enabled in the server configuration")
    store = QueryStore(
        LoggedFirestoreClient(
            project=config.firestore.project_id or None,
            database=config.firestore.database,
        ),
        namespace=config.firestore.namespace,
    )
    try:
        game = store.get_game(GAME_ID)
        if game is None or not isinstance(game.import_package, dict):
            raise RuntimeError("The published four-player chess package is unavailable in Firestore")
        return game, copy.deepcopy(game.import_package)
    finally:
        store.close()


def candidate_package(source: dict, game, live: dict, secret: str) -> dict:
    """Combine reviewed code and examples with live-only package extensions."""
    from game_platform.agent_import import LANGUAGES
    from game_platform.game_tutorial import vocabulary

    # Source-controlled cases are the acceptance contract for the source-controlled
    # server. Replace stale cases by name, but retain any live-only cases.
    unit_tests = copy.deepcopy(live.get("unit_tests") or {})
    reviewed_tests = copy.deepcopy(source.get("unit_tests") or {})
    for key, value in reviewed_tests.items():
        if key != "cases":
            unit_tests[key] = value
    live_cases = unit_tests.get("cases") or []
    reviewed_cases = reviewed_tests.get("cases") or []
    reviewed_by_name = {case.get("name"): case for case in reviewed_cases
                        if isinstance(case, dict) and isinstance(case.get("name"), str)}
    merged_cases = []
    for case in live_cases:
        name = case.get("name") if isinstance(case, dict) else None
        if name in reviewed_by_name:
            merged_cases.append(reviewed_by_name.pop(name))
        else:
            merged_cases.append(case)
    merged_cases.extend(reviewed_by_name.values())
    unit_tests["cases"] = merged_cases

    language = live.get("language")
    if not isinstance(language, str):
        language = next((locale for locale, item in live.get("translations", {}).items()
                         if item.get("display_name") == game.name
                         and item.get("short_description") == game.description), "en")
    required_locales = set(LANGUAGES) - {language}
    source_translations = source.get("translations") or {}
    if set(source_translations) != required_locales:
        raise RuntimeError("The reviewed presentation translations do not cover the supported languages")

    translations = {}
    existing_translations = live.get("translations") or {}
    ui_strings = source["declarative_ui"].get("strings") or {}
    tutorial_strings = set(vocabulary((live.get("tutorial") or {}).get("html", "")))
    walkthrough = live.get("walkthrough") or source["walkthrough"]
    tutorial_strings.update(step["text"] for step in walkthrough["steps"] if step.get("text"))
    for locale in sorted(required_locales):
        template = copy.deepcopy(source_translations[locale])
        existing = existing_translations.get(locale) or {}
        # Keep current translated copy for text that already exists, and use the
        # reviewed package's translation for any newly introduced UI strings.
        template["client_strings"] = {
            key: (existing.get("client_strings") or {}).get(
                key, template["client_strings"].get(key, value)
            )
            for key, value in ui_strings.items()
        }
        template["tutorial_strings"] = {
            key: (existing.get("tutorial_strings") or {}).get(
                key, template["tutorial_strings"].get(key, key)
            )
            for key in tutorial_strings
        }
        if set(template["client_strings"]) != set(ui_strings):
            raise RuntimeError(f"The reviewed translation map for {locale} does not match the updated UI")
        if set(template["tutorial_strings"]) != tutorial_strings:
            raise RuntimeError(f"The reviewed translation map for {locale} does not match the live tutorial")
        translations[locale] = template

    package = {
        "game_id": GAME_ID,
        "game_addition_request_id_and_secret": secret,
        "name": game.name,
        "description": source["description"],
        "alternative_names": list(game.alternative_names),
        "hidden_alternative_names": list(game.hidden_alternative_names),
        "allowed_player_counts": list(game.rules.allowed_player_counts),
        "allows_leave_mid_match": game.rules.allows_leave_mid_match,
        "allows_join_mid_match": game.rules.allows_join_mid_match,
        "all_state_public": game.all_state_public,
        "server_code": source["server_code"],
        "language": language,
        "rules": source["rules"],
        "ui_instructions": source["ui_instructions"],
        "tutorial": copy.deepcopy(live.get("tutorial")),
        "walkthrough": walkthrough,
        "images": copy.deepcopy(live.get("images")),
        "unit_tests": unit_tests,
        "translations": translations,
        "declarative_ui": source["declarative_ui"],
    }
    if game.category:
        package["category"] = game.category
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
    repository = Path(__file__).resolve().parents[1]
    try:
        source_text = subprocess.check_output(
            ["git", "-C", str(repository), "show", f"origin/main:games/declarative/{KIND}.json"],
            text=True, stderr=subprocess.DEVNULL,
        )
        source = json.loads(source_text)
    except (subprocess.CalledProcessError, json.JSONDecodeError):
        raise RuntimeError("Could not load the reviewed four-player chess package from main") from None
    if matches_source(current, source):
        marker.parent.mkdir(parents=True, exist_ok=True)
        marker.write_text(f"{GAME_ID} {current['version']}\n")
        os.chmod(marker, 0o600)
        print(f"Four-player chess logic and status update already live at v{current['version']}.", flush=True)
        return

    live_game, live_package = read_live_package(config_path)
    if (live_game.id != GAME_ID or live_game.version != current.get("version")
            or live_game.name != current.get("name") or live_game.server_code != current.get("server_code")):
        raise RuntimeError("The live game changed while its Firestore package was being read")
    package = candidate_package(source, live_game, live_package, secret)
    body = GameImport.model_validate(package)
    from game_platform.game_text import extract_strings
    from game_platform.game_tutorial import vocabulary
    runtime_strings = extract_strings(body.client_code) or {}
    expected_keys = set(runtime_strings)
    tutorial_keys = set(vocabulary(body.tutorial.get("html", "")))
    tutorial_keys.update(step.text for step in body.walkthrough.steps if step.text)
    for locale, translation in body.translations.items():
        supplied_keys = set(translation.client_strings)
        if supplied_keys != expected_keys:
            missing = sorted(expected_keys - supplied_keys)
            extra = sorted(supplied_keys - expected_keys)
            raise RuntimeError(
                f"Updated UI translation keys for {locale} do not match its generated client: "
                f"{len(missing)} missing {missing[:8]}, {len(extra)} extra {extra[:8]}"
            )
        tutorial_supplied = set(translation.tutorial_strings)
        if tutorial_supplied != tutorial_keys:
            missing = sorted(tutorial_keys - tutorial_supplied)
            extra = sorted(tutorial_supplied - tutorial_keys)
            raise RuntimeError(
                f"Updated tutorial translation keys for {locale} do not match the live tutorial: "
                f"{len(missing)} missing {missing[:8]}, {len(extra)} extra {extra[:8]}"
            )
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
        {
            "game_addition_request_id_and_secret": secret,
            "description": body.description,
            "rules": body.rules,
            "ui_instructions": body.ui_instructions,
            "server_code": body.server_code,
            "unit_tests": body.unit_tests,
            "declarative_ui": new_ui,
            "walkthrough": body.walkthrough.model_dump(),
            "translations": {locale: item.model_dump() for locale, item in body.translations.items()},
        },
        method="PATCH",
    )
    require_expected_game(updated)
    if not matches_source(updated, source):
        raise RuntimeError("The production API did not return the reviewed chess logic and presentation")

    marker.parent.mkdir(parents=True, exist_ok=True)
    marker.write_text(f"{GAME_ID} {updated['version']}\n")
    os.chmod(marker, 0o600)
    print(f"Verified four-player chess logic and status update live at v{updated['version']}.", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--marker", type=Path, default=Path(
        "/opt/game-platform/release-state/four-player-chess-logic-status-animation-v1"))
    args = parser.parse_args()
    publish(args.config, args.marker)


if __name__ == "__main__":
    main()
