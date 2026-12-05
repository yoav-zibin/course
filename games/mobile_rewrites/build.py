"""Build versionable declarative packages from the original mobile game sources."""

import argparse
import html
import json
from pathlib import Path

from game_platform.game_logic import GameLogic

HERE = Path(__file__).resolve().parent
GAMES = HERE.parent / "declarative"
LOCALES = ("en", "es", "fr", "de", "pt", "zh", "hi", "ar")
LABELS = (
    ("Choose an action", "Elige una acción", "Choisissez une action", "Wähle eine Aktion", "Escolha uma ação", "选择行动", "एक चाल चुनें", "اختر إجراءً"),
    ("Write, then choose", "Escribe y elige", "Écrivez puis choisissez", "Schreibe und wähle", "Escreva e escolha", "写完再选择", "लिखें, फिर चुनें", "اكتب ثم اختر"),
    ("Make a guess", "Haz una suposición", "Faites un choix", "Gib einen Tipp ab", "Dê o seu palpite", "做出猜测", "अपना अनुमान लगाएँ", "اختر تخمينك"),
    ("Remember the trail", "Recuerda el camino", "Mémorisez le parcours", "Merke dir den Weg", "Memorize o percurso", "记住路径", "रास्ता याद रखें", "تذكّر المسار"),
    ("Your text", "Tu texto", "Votre texte", "Dein Text", "O seu texto", "输入文字", "अपना पाठ", "نصك"),
    ("Choose an available action.", "Elige una acción disponible.", "Choisissez une action disponible.", "Wähle eine verfügbare Aktion.", "Escolha uma ação disponível.", "请选择可用行动。", "उपलब्ध चाल चुनें।", "اختر إجراءً متاحًا."),
)
COLOR_PAIRS = (
    ("#263a4a", "#d9a256"), ("#183943", "#8ce1c7"), ("#443327", "#f7cb8a"),
    ("#442938", "#f29a9e"), ("#273045", "#e1ac7d"), ("#253350", "#b3bdff"),
    ("#422b4c", "#efa8db"), ("#212f4a", "#8bd6ec"), ("#3e302c", "#fac78e"),
    ("#354125", "#bbdd85"), ("#263e33", "#9ddba9"), ("#422b33", "#f2aaba"),
)
def integer(lo, hi):
    return {"type": "integer", "minimum": lo, "maximum": hi}


def string(length):
    return {"type": "string", "maxLength": length}


def array(items, limit):
    return {"type": "array", "items": items, "maxItems": limit}


def obj(**properties):
    return {"type": "object", "properties": properties, "required": list(properties), "additionalProperties": False}


def schemas():
    seat = integer(0, 3)
    common = dict(seat=seat, step=integer(0, 36), scores=array(integer(0, 400), 4),
                  history=array(string(160), 6), over={"type": "boolean"}, winners=array(seat, 4))
    last = obj(seat=seat, label=string(80), entry=string(72))
    state = obj(**common, data={"type": "object", "maxProperties": 12},
                last={"anyOf": [last, {"type": "null"}]})
    view = obj(**common, board=array(string(160), 12),
               hint={"enum": ["choose", "guess", "write", "remember"]},
               options=array(obj(index=integer(0, 15), label=string(80), text={"type": "boolean"}), 14))
    view["properties"]["wide"] = {"type": "boolean"}
    move = obj(index=integer(0, 15))
    move["properties"]["entry"] = {"type": "string", "minLength": 1, "maxLength": 72}
    return {"state": state, "view": view, "move": move}


def artwork(view, title, colors, motif):
    bg, accent = colors
    parts = [f'<rect width="480" height="270" fill="{bg}"/>']
    if view is None:
        for i in range(6):
            x, y = 75 + 66 * i, 131 + (i % 2 * 2 - 1) * (19 + motif * 2)
            parts.append(f'<rect x="{x-22}" y="{y-22}" width="44" height="44" rx="10" fill="{accent}" opacity="{0.4+i/10}" transform="rotate({motif*6+i*18} {x} {y})"/>')
        parts.append(f'<circle cx="241" cy="135" r="{84+motif*2}" fill="none" opacity="0.35" stroke="{accent}" stroke-width="4"/>')
    else:
        for i, value in enumerate(view["board"][:12]):
            x, y = 33 + (i % 3) * 144, 38 + (i // 3) * 52
            parts.append(f'<rect x="{x}" y="{y}" width="126" height="41" rx="5" fill="{accent}"/><text x="{x+63}" y="{y+27}" text-anchor="middle" fill="{bg}" font-size="13">{html.escape(value[:13])}</text>')
        for i, score in enumerate(view["scores"]):
            parts.append(f'<text x="{35+104*i}" y="254" fill="{accent}" font-size="18">{i+1} · {score}</text>')
    return {"caption": title, "svg": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270">' + "".join(parts) + "</svg>"}


def examples(code, game_schemas, counts, colors, motif, middle, stake=2):
    logic = GameLogic(code, game_schemas=game_schemas)
    seed = 31
    roster = [{"id": f"p{i}", "display_name": name, "kind": "human", "picture_url": "", "max_loss": stake}
              for i, name in enumerate(("Ada", "Sam", "Jules", "Ola")[:min(counts)])]
    ctx = {"players": roster, "pot": len(roster) * stake, "move_count": 0, "seed": seed}
    result = logic.call("newMatch", ctx=ctx, seed=seed)
    cases = []
    while result["turn"] is not None:
        before = result["state"]
        mover = result["turn"][0]
        ctx["move_count"] = before["step"]
        move = logic.call("computerMove", before, mover, ctx=ctx, seed=seed)
        result = logic.call("applyMove", before, mover, move, ctx=ctx, seed=seed)
        after = result["state"]
        if ctx["move_count"] == 0:
            kind, title = "initial", "Apply the first available action"
        elif result["turn"] is None:
            kind, title = "terminal", "Resolve the final action"
        elif ctx["move_count"] in middle:
            kind, title = "intermediate", middle[ctx["move_count"]]
        else:
            continue
        def view(state, player):
            return logic.call("viewFor", state, player, ctx=ctx, seed=seed)
        before_views = (view(before, mover), view(before, None))
        after_views = (view(after, mover), view(after, None))
        case = dict(kind=kind, name=title, description=title, ctx=ctx.copy(), state=before,
                    player_id=mover, other_player_id=None, move=move, expected_state=after,
                    expected_turn=result["turn"], view_of_mover=before_views[0], view_of_other=before_views[1],
                    expected_view_of_mover=after_views[0], expected_view_of_other=after_views[1],
                    images=[artwork(v, caption, colors, motif) for v, caption in zip(before_views+after_views,
                            ("Mover before", "Spectator before", "Mover after", "Spectator after"))])
        if kind == "terminal":
            case.update(expected_payouts=result["payouts"], expected_outcome=result["outcome"])
        cases.append(case)
    return cases


def build(record, motif):
    key, name, original, old_file, rules_by_locale = record
    original_package = json.loads((GAMES / f"{old_file}.json").read_text())
    player_counts = original_package["allowed_player_counts"]
    words = {lang: dict(zip(("choose", "write", "guess", "remember", "entry", "server_choose_an_available_action"),
                            (row[i] for row in LABELS)))
             for i, lang in enumerate(LOCALES)}
    colors = COLOR_PAIRS[motif]
    designs = (HERE / "designs.js").read_text()
    start = designs.index(f"const {key} =")
    next_design = designs.find("\nconst ", start)
    design = designs[start:] if next_design == -1 else designs[start:next_design]
    code = (HERE / "rules.js").read_text() + "\n" + design.strip() + f"\nconst SPEC = {key};\n"
    game_schemas = schemas()
    if key == "thread_and_tale":
        for scope in ("state", "view"):
            game_schemas[scope]["properties"]["history"] = array(string(72), 8)
        view_schema = game_schemas["view"]
        view_schema["properties"]["relay"] = obj(
            icon=integer(0, 5), used=array(integer(0, 5), 6), threads=integer(0, 3),
            repeated={"type": "boolean"}, lastSeat={"type": ["integer", "null"], "minimum": 0, "maximum": 3},
        )
        view_schema["required"].append("relay")
    if key == "relay_nine":
        view_schema = game_schemas["view"]
        view_schema["properties"]["relay"] = obj(
            cells=array(integer(0, 5), 3), hull=integer(0, 5), round=integer(0, 9),
            incoming=array(integer(0, 2), 3), queued=array(integer(0, 2), 3),
            last={"anyOf": [obj(seat=integer(0, 2), index=integer(0, 6), gain=integer(0, 2)),
                            {"type": "null"}]},
            hits={"type": ["integer", "null"], "minimum": 0, "maximum": 2},
        )
        view_schema["required"].append("relay")
    if key == "trouble_ledger":
        view_schema = game_schemas["view"]
        latest = obj(seat=integer(0, 3), index=integer(0, 2), points=integer(-1, 2),
                     crisis={"type": "boolean"})
        view_schema["properties"]["ledger"] = obj(
            risk=integer(0, 6), reserve=integer(0, 20), scenes=integer(0, 13),
            latest={"anyOf": [latest, {"type": "null"}]},
        )
        view_schema["required"].append("ledger")
    if key == "four_seasons_commons":
        view_schema = game_schemas["view"]
        last_action = obj(seat=integer(0, 3), index=integer(0, 9), project=integer(0, 2),
                          points=integer(1, 7), waterChange=integer(-1, 2))
        view_schema["properties"]["commons"] = obj(
            grid=array(integer(-1, 2), 9), water=integer(0, 8), project=integer(0, 2),
            cap={"const": 8}, points=array(integer(0, 7), 9),
            last={"anyOf": [last_action, {"type": "null"}]},
        )
        view_schema["required"].append("commons")
    if key == "signal_lexicon":
        view_schema = game_schemas["view"]
        view_schema["properties"]["last_guess"] = {
            "anyOf": [obj(chosen=string(4), answer=string(4)), {"type": "null"}],
        }
        view_schema["required"].append("last_guess")
    if key == "alibi_archive":
        view_schema = game_schemas["view"]
        view_schema["properties"]["archive"] = obj(
            files=array(obj(bit=integer(0, 2), result={"type": ["boolean", "null"]}), 5),
            cleared=array(integer(0, 7), 7),
            culprit={"type": ["integer", "null"], "minimum": 0, "maximum": 7},
            latest={"type": ["integer", "null"], "minimum": 0, "maximum": 12},
        )
        view_schema["required"].append("archive")
    middle = {i: f"Advance the game at action {i+1}" for i in (1, 3)}
    if key == "straight_face_studio":
        view = game_schemas["view"]
        view["properties"]["studio"] = obj(
            cue=string(2), judge=integer(0, 3), submitted=integer(0, 3),
            lastWinner={"type": ["integer", "null"], "minimum": 0, "maximum": 3},
        )
        view["required"].append("studio")
        middle = {1: "Reveal the anonymous entries", 2: "Award two points and rotate the judge"}
    if key == "barnyard_relay":
        view_schema = game_schemas["view"]
        view_schema["properties"]["relay"] = obj(
            recalled=integer(0, 7), chances=integer(0, 4),
            last_guess={"anyOf": [obj(symbol=string(4), correct={"type": "boolean"}), {"type": "null"}]},
        )
        view_schema["required"].append("relay")
        middle = {6: "Reveal the seventh symbol", 7: "Hide the full trail"}
    cases = examples(code, game_schemas, player_counts, colors, motif, middle,
                     stake=0 if key == "straight_face_studio" else 2)
    case_images = [case["images"][2] for case in cases[:3]]
    bg, accent = colors
    card = {"shape": "rect", "width": 140, "height": 45, "color": accent, "text_color": bg, "font_size": 16}
    def instructions(lang):
        return words[lang]["write" if "textChoice" in design else "choose"]
    rules = rules_by_locale[0]
    translations = {}
    for lang, translated in zip(LOCALES[1:], rules_by_locale[1:]):
        translations[lang] = dict(display_name=name, short_description=translated, game_logic_rules=translated,
                                  game_ui_rules=instructions(lang), tutorial_strings={rules: translated},
                                  client_strings=words[lang])
    package = dict(
        name=name, description=rules, rules=rules, ui_instructions=instructions("en"),
        language="en", allowed_player_counts=player_counts, all_state_public=False,
        allows_join_mid_match=False, allows_leave_mid_match=False,
        alternative_names=[], hidden_alternative_names=[original],
        tutorial={"text": rules, "html": '<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><p>' + html.escape(rules) + '</p></body></html>'},
        images=[artwork(None, name, colors, motif), *case_images],
        declarative_ui={
            "format": "buildplay-ui", "version": 1, "viewport": {"width": 480, "height": 540},
            "boards": [{"id": "table", "kind": "free", "x": 0, "y": 0, "width": 480, "height": 540,
                        "color": bg, "line_color": bg}],
            "piece_types": {"tile": card, "wide": {**card, "width": 439, "height": 26}},
            "strings": words["en"],
            "ui_code": "const WORDS = " + json.dumps(words["en"], ensure_ascii=False) + ";\n" + (HERE / "scene.js").read_text(),
        },
        server_code=code, translations=translations,
        unit_tests={**{f"{key}_schema": value for key, value in game_schemas.items()}, "cases": cases},
        game_addition_request_id_and_secret=f"example-package-{key}",
    )
    if key == "trouble_ledger":
        localized = json.loads((HERE / "trouble_ledger_strings.json").read_text())
        for lang, labels in localized.items():
            words[lang] = {
                "server_choose_an_available_action": words[lang]["server_choose_an_available_action"],
                **{k: v for k, v in labels.items() if k not in ("description", "rules")},
            }
        english = localized["en"]
        rules = english["rules"]
        for lang, entry in translations.items():
            labels = localized[lang]
            entry.update(short_description=labels["description"], game_logic_rules=labels["rules"],
                         game_ui_rules=labels["instructions"], tutorial_strings={rules: labels["rules"]},
                         client_strings=words[lang])
        package.update(
            description=english["description"], rules=rules, ui_instructions=english["instructions"],
            tutorial={"text": rules, "html": '<html><head><meta name="viewport" content="width=device-width, '
                      'initial-scale=1"></head><body><p>' + html.escape(rules) + '</p></body></html>'},
        )
        counter = {"shape": "rect", "width": 106, "height": 32, "font_size": 20}
        package["declarative_ui"].update(
            viewport={"width": 390, "height": 351, "camera_controls": True},
            boards=[{"id": "table", "kind": "free", "x": 0, "y": 0, "width": 390, "height": 351,
                     "color": bg, "line_color": bg}],
            piece_types={
                "counter": {**counter, "color": "#6c4355", "text_color": "#fff5ea"},
                "warning": {**counter, "color": "#ffcf9d", "text_color": "#442938"},
            },
            strings=words["en"],
            ui_code="const WORDS = " + json.dumps(words["en"], ensure_ascii=False, indent=2) + ";\n\n"
                    + (HERE / "trouble_ledger_ui.js").read_text(),
        )
    if key == "signal_lexicon":
        localized = json.loads((HERE / "signal_lexicon_strings.json").read_text())
        words = {lang: {"server_choose_an_available_action": words[lang]["server_choose_an_available_action"],
                        **localized[lang]} for lang in LOCALES}
        for lang, entry in translations.items():
            entry["client_strings"] = words[lang]
        package["declarative_ui"].update(
            viewport={"width": 390, "height": 456},
            boards=[{"id": "table", "kind": "free", "x": 0, "y": 0, "width": 390, "height": 456,
                     "color": bg, "line_color": bg}],
            piece_types={
                "secret": {**card, "width": 94, "height": 82, "font_size": 45},
                "guess": {**card, "width": 106, "height": 44, "font_size": 29},
                "word": {**card, "width": 172, "height": 25, "font_size": 16},
            },
            strings=words["en"],
            ui_code="const WORDS = " + json.dumps(words["en"], ensure_ascii=False, indent=2) + ";\n\n"
                    + (HERE / "signal_lexicon_ui.js").read_text(),
        )
    if key == "alibi_archive":
        localized = json.loads((HERE / "alibi_archive_strings.json").read_text())
        instructions_by_locale = {lang: localized[lang].pop("instructions") for lang in LOCALES}
        words = {lang: {"server_choose_an_available_action": words[lang]["server_choose_an_available_action"],
                        **localized[lang]} for lang in LOCALES}
        for lang, entry in translations.items():
            entry.update(game_ui_rules=instructions_by_locale[lang], client_strings=words[lang])
        package["ui_instructions"] = instructions_by_locale["en"]
        tile = {**card, "height": 42, "text_color": "#f4e5d4", "font_size": 17}
        package["declarative_ui"].update(
            viewport={"width": 360, "height": 332, "camera_enabled": False},
            boards=[{"id": "table", "kind": "free", "x": 0, "y": 0, "width": 360, "height": 332,
                     "color": "#25202e", "line_color": "#25202e"}],
            piece_types={
                "file": {**tile, "width": 64, "color": "#3f354c"},
                "file_action": {**tile, "width": 64, "color": "#906440", "text_color": "#ffffff"},
                "evidence": {**tile, "width": 64, "color": "#274b4a"},
                "suspect": {**tile, "width": 81, "color": "#3f354c"},
                "suspect_action": {**tile, "width": 81, "color": "#63496e"},
                "cleared": {**tile, "width": 81, "color": "#403640", "text_color": "#d0b9c6"},
                "selected": {**tile, "width": 81, "color": "#f8ca86", "text_color": "#25202e"},
                "culprit": {**tile, "width": 81, "color": "#acd8b8", "text_color": "#25202e"},
                "confirm": {**tile, "width": 156, "color": "#f8ca86", "text_color": "#25202e"},
                "cancel": {**tile, "width": 156, "color": "#63496e"},
            },
            strings=words["en"],
            ui_code="const WORDS = " + json.dumps(words["en"], ensure_ascii=False, indent=2) + ";\n\n"
                    + (HERE / "alibi_archive_ui.js").read_text(),
        )
    if key == "relay_nine":
        localized = json.loads((HERE / "relay_nine_strings.json").read_text())
        words = {lang: {"server_choose_an_available_action": words[lang]["server_choose_an_available_action"],
                        **localized[lang]} for lang in LOCALES}
        for lang, entry in translations.items():
            entry.update(game_ui_rules=words[lang]["instructions"], client_strings=words[lang])
        package["ui_instructions"] = words["en"]["instructions"]
        tile = {**card, "width": 108, "height": 44, "font_size": 17}
        charge = {**tile, "color": "#8ee8d7", "text_color": "#112639"}
        intercept = {**tile, "color": "#ffd49a", "text_color": "#112639"}
        idle = {**tile, "color": "#293b50", "text_color": "#c0cfda"}
        board_color = "#142539"
        package["declarative_ui"].update(
            viewport={"width": 360, "height": 382},
            boards=[{"id": "table", "kind": "free", "x": 0, "y": 0, "width": 360, "height": 382,
                     "color": board_color, "line_color": board_color}],
            piece_types={
                "lane": {**idle, "height": 30, "font_size": 20},
                "threat": {**intercept, "height": 29},
                "clear": {**idle, "height": 29},
                "charge": charge, "charge_idle": idle,
                "intercept": intercept, "intercept_idle": idle,
                "guard": {**charge, "color": "#bad8ed"}, "guard_idle": idle,
                "repair": {**charge, "width": 338}, "repair_idle": {**idle, "width": 338},
            },
            strings=words["en"],
            ui_code="const WORDS = " + json.dumps(words["en"], ensure_ascii=False, indent=2) + ";\n\n"
                    + (HERE / "relay_nine_ui.js").read_text(),
        )
    if key == "thread_and_tale":
        labels = json.loads((HERE / "thread_and_tale_strings.json").read_text())
        for lang in LOCALES:
            words[lang] = {"server_choose_an_available_action": words[lang]["server_choose_an_available_action"],
                           **labels[lang]}
        for lang, entry in translations.items():
            entry.update(game_ui_rules=words[lang]["instructions"], client_strings=words[lang])
        package["ui_instructions"] = words["en"]["instructions"]
        package["declarative_ui"].update(
            viewport={"width": 380, "height": 296, "camera_enabled": False},
            boards=[{"id": "table", "kind": "free", "x": 0, "y": 0, "width": 380, "height": 296,
                     "color": bg, "line_color": bg}],
            piece_types={
                "fresh": {**card, "width": 48, "height": 38, "color": "#64505e", "text_color": "#ffffff", "font_size": 22},
                "used": {**card, "width": 48, "height": 38, "font_size": 22},
            },
            strings=words["en"],
            ui_code="const WORDS = " + json.dumps(words["en"], ensure_ascii=False) + ";\n"
                    + (HERE / "thread_and_tale_ui.js").read_text(),
        )
    if key == "crossroads_journal":
        words = json.loads((HERE / "crossroads_journal_strings.json").read_text())
        for lang, entry in translations.items():
            entry["client_strings"] = words[lang]
        package["images"][0] = original_package["images"][0]
        package["declarative_ui"].update(
            viewport={"width": 480, "height": 368},
            boards=[{"id": "table", "kind": "free", "x": 0, "y": 0, "width": 480, "height": 368,
                     "color": "#34271f", "line_color": "#34271f"}],
            piece_types={
                kind: {"shape": "rect", "width": 106, "height": 49, "color": color}
                for kind, color in [("tile", "#eddfc3"), ("current", "#ffd587"), ("legal", "#a4e3d3")]
            },
            strings=words["en"],
            ui_code="const WORDS = " + json.dumps(words["en"], ensure_ascii=False, indent=2) + ";\n\n"
                    + (HERE / "crossroads_journal_ui.js").read_text(),
        )
    if key == "barnyard_relay":
        localized = json.loads((HERE / "barnyard_relay_strings.json").read_text())
        words = {lang: {"server_choose_an_available_action": words[lang]["server_choose_an_available_action"],
                        **localized[lang]} for lang in LOCALES}
        for lang, entry in translations.items():
            entry.update(game_ui_rules=words[lang]["instructions"], client_strings=words[lang])
        package["ui_instructions"] = words["en"]["instructions"]
        tile = {"shape": "rect", "width": 72, "height": 48, "font_size": 25}
        bg = "#243524"
        package["declarative_ui"].update(
            viewport={"width": 360, "height": 300},
            boards=[{"id": "table", "kind": "free", "x": 0, "y": 0, "width": 360, "height": 300,
                     "color": bg, "line_color": bg}],
            piece_types={
                "empty": {**tile, "color": "#374b34", "text_color": "#e1ead5", "font_size": 17},
                "revealed": {**tile, "color": "#e5efce", "text_color": bg},
                "latest": {**tile, "color": "#ffdc83", "text_color": bg},
                "choice": {**tile, "width": 104, "color": "#cce898", "text_color": bg},
                "waiting": {**tile, "width": 104, "color": "#43583d", "text_color": "#edf6e3"},
            },
            strings=words["en"],
            ui_code="const WORDS = " + json.dumps(words["en"], ensure_ascii=False, indent=2) + ";\n\n"
                    + (HERE / "barnyard_relay_ui.js").read_text(),
        )
    if key == "four_seasons_commons":
        localized = json.loads((HERE / "four_seasons_commons_strings.json").read_text())
        words = {lang: {"server_choose_an_available_action": words[lang]["server_choose_an_available_action"],
                        **localized[lang]} for lang in LOCALES}
        for lang, entry in translations.items():
            entry.update(game_ui_rules=words[lang]["instructions"], client_strings=words[lang])
        package["ui_instructions"] = words["en"]["instructions"]
        tile = {"shape": "rect", "width": 102, "height": 51, "font_size": 23}
        package["declarative_ui"].update(
            viewport={"width": 360, "height": 430},
            boards=[{"id": "table", "kind": "free", "x": 0, "y": 0, "width": 360, "height": 430,
                     "color": "#223b31", "line_color": "#223b31"}],
            piece_types={
                "legal": {**tile, "color": "#a7e1b4", "text_color": "#172c24"},
                "built": {**tile, "color": "#405e51", "text_color": "#fff7df"},
                "latest": {**tile, "color": "#60754b", "text_color": "#fff7df"},
                "empty": {**tile, "color": "#2c4a3d", "text_color": "#b7cbb9"},
                "refill": {**tile, "width": 326, "height": 48, "font_size": 18,
                           "color": "#92d7e8", "text_color": "#173342"},
            },
            strings=words["en"],
            ui_code="const WORDS = " + json.dumps(words["en"], ensure_ascii=False) + ";\n\n"
                    + (HERE / "four_seasons_commons_ui.js").read_text(),
        )
    if key == "era_weavers":
        localized = json.loads((HERE / "era_weavers_strings.json").read_text())
        words = {lang: {"server_choose_an_available_action": words[lang]["server_choose_an_available_action"],
                        **localized[lang]} for lang in LOCALES}
        for lang, entry in translations.items():
            entry.update(game_ui_rules=words[lang]["instructions"], client_strings=words[lang])
        package["ui_instructions"] = words["en"]["instructions"]
        board_color = "#192940"
        package["declarative_ui"].update(
            viewport={"width": 360, "height": 394},
            boards=[{"id": "table", "kind": "free", "x": 0, "y": 0, "width": 360, "height": 394,
                     "color": board_color, "line_color": board_color}],
            piece_types={
                "event": {"shape": "rect", "width": 336, "height": 23, "font_size": 16,
                          "color": "#304867", "text_color": "#fff4db"},
            },
            strings=words["en"],
            ui_code="const WORDS = " + json.dumps(words["en"], ensure_ascii=False, indent=2) + ";\n\n"
                    + (HERE / "era_weavers_ui.js").read_text(),
        )
    if key == "straight_face_studio":
        localized = json.loads((HERE / "straight_face_studio_strings.json").read_text())
        words = {lang: {"server_choose_an_available_action": words[lang]["server_choose_an_available_action"],
                        **localized[lang]} for lang in LOCALES}
        for lang, entry in translations.items():
            entry.update(game_ui_rules=words[lang]["instructions"], client_strings=words[lang])
        package["ui_instructions"] = words["en"]["instructions"]
        package["declarative_ui"].update(
            viewport={"width": 420, "height": 320},
            boards=[{"id": "table", "kind": "free", "x": 0, "y": 0, "width": 420, "height": 320,
                     "color": "#302437", "line_color": "#302437"}],
            piece_types={
                "cue": {"shape": "rect", "width": 58, "height": 54, "font_size": 29,
                        "color": "#f3d598", "text_color": "#302437"},
                "divider": {"shape": "rect", "width": 384, "height": 1, "color": "#7e647e"},
            },
            strings=words["en"],
            ui_code="const WORDS = " + json.dumps(words["en"], ensure_ascii=False, indent=2) + ";\n\n"
                    + (HERE / "straight_face_studio_ui.js").read_text(),
        )
    return package


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*")
    args = parser.parse_args()
    for i, record in enumerate(json.loads((HERE / "catalog.json").read_text())):
        key = record[0]
        if not args.games or key in args.games:
            path = GAMES / f"{key}.json"
            path.write_text(json.dumps(build(record, i), ensure_ascii=False, indent=2) + "\n")
            print(path.name, flush=True)
