"""Compile the planning boards for Wallenstein, Lewis & Clark, and Fresco."""
import json
import re

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {"wallenstein": ("#3d4942", "#526652"), "lewis_and_clark": ("#39494d", "#516c70"),
         "fresco": ("#463e47", "#655466")}
PLAYER_COLORS = ("#dfae9e", "#aabfe5", "#efd095", "#a7ceba", "#cfb3dd")
PAINT = ("#db8d88", "#e8cb73", "#92b4e3", "#e2aa7e", "#9fc58d", "#c1a1d9")


def data_after(code, name):
    text = re.search(r"\b" + name + "=", code)[0]
    return json.JSONDecoder().raw_decode(code.split(text, 1)[1])[0]


def rebuild(package, kind, source):
    color, field = GAMES[kind]
    strings = package["declarative_ui"]["strings"]
    code = package["server_code"]
    settings, common = {"kind": kind}, ""
    if kind == "wallenstein":
        settings["alphabet"] = re.search(r"const WA='([^']+)'", code)[1]
    if kind == "lewis_and_clark":
        settings["finish"] = 39
        settings["cards"] = LEWIS_CARD_NAMES
    if kind == "fresco":
        settings["fresco"] = {
            "alphabet": re.search(r"const FR_AL='([^']+)'", code)[1],
            **{key: data_after(code, name) for key, name in {
                "wake3":"FR_WAKE3", "wake4":"FR_WAKE4", "points":"FR_POINTS",
                "recipes":"FR_RECIPES", "market":"FR_MARKET"}.items()},
        }
        common = code[code.index("function frAltar"):code.index("function frPay")]
    types = {
        "selected": tile(68 if kind == "wallenstein" else 108, 64, "#e6cf88", 20),
        "available": tile(108, 65, "#b6d2b0", 18),
        "unowned": tile(66 if kind == "wallenstein" else 106, 64, "#aaada3", 17),
        "special": tile(66, 64, "#a291a6", 18),
        "river": tile(72, 52, "#a0bef0", 19),
        "mountain": tile(72, 52, "#d5b798", 19),
        "portfolio": tile(105 if kind == "fresco" else 87, 65 if kind == "fresco" else 55, "#dbc9ab", 18),
        "marker": tile(24, 24, "#edcc89", 16),
    }
    types.update({f"color_{i}": tile(66, 64, c, 21) for i, c in enumerate(PLAYER_COLORS)})
    types.update({f"badge_{i}": tile(25, 25, c, 15, "circle") for i, c in enumerate(PLAYER_COLORS)})
    types.update({f"pigment_{i}": tile(15, 15, c, 11, "circle") for i, c in enumerate(PAINT)})
    height = 784
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 680, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 680, "height": height,
             "color": color, "line_color": color},
            {"id": "field", "kind": "zone", "x": 14, "y": 175, "width": 652, "height": 421,
             "color": field, "line_color": "#ae9d82"},
        ],
        "piece_types": types, "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + common + source,
    }


LEWIS_CARD_NAMES = {'1': 'Hay',
 '2': 'Little Raven',
 '8': 'John Robertson',
 '11': 'John Newman',
 '15': 'Toussaint Charbonneau',
 '17': 'Joseph Gravelines',
 '4': 'Ebenezer Tuttle',
 '5': 'René Jessaume',
 '6': 'Big Horse',
 '7': 'Moses B. Reed',
 '9': 'Joseph Barter',
 '14': 'Cuscalar',
 '10': 'J. Baptiste Deschamps',
 '16': 'F. Antoine Larocque',
 '18': 'John Boley',
 '3': 'Buffalo Medicine',
 '12': 'Charles Mackenzie',
 '13': 'John Dame',
 '23': 'Yellept',
 '25': 'Three Eagles',
 '27': 'Man Crow',
 '28': 'Cutssahnem',
 '29': 'Black Buffalo',
 '19': 'John Hay',
 '22': 'Black Moccasin',
 '24': 'P. Antoine Tabeau',
 '26': 'Hawk’s Feather',
 '31': 'Richard Warfington',
 '33': 'Weuche',
 '21': 'Dickson & Hancock',
 '32': 'James Mackay',
 '35': 'The Partisan',
 '36': 'Nicholas Jarrot',
 '20': 'Big White',
 '30': 'Half Man',
 '34': 'Pierre Dorion',
 '39': 'Black Cat',
 '40': 'Twisted Hair',
 '46': 'Daniel Boone',
 '50': 'George Drouillard',
 '51': 'Tetoharsky',
 '53': 'Sacagawea',
 '41': 'Cameahwait',
 '45': 'Watkuweis',
 '47': 'Old Toby',
 '48': 'Coboway',
 '54': 'Cut Nose',
 '38': 'Hugh Heney',
 '42': 'Broken Arm',
 '52': 'One Eye',
 '37': 'Régis Loisel',
 '43': 'Comcomly',
 '44': 'Little Thief',
 '49': 'Crow at Rest',
 '100': 'Meriwether Lewis',
 '101': 'Pierre Cruzatte',
 '102': 'Hugh McNeal',
 '103': 'Seaman',
 '104': 'Alexander H. Willard',
 '105': 'Richard Windsor',
 '106': 'William Clark',
 '107': 'François Labiche',
 '108': 'John B. Thompson',
 '109': 'York',
 '110': 'Joseph Whitehouse',
 '111': 'Joseph & Ruben Field'}


if __name__ == "__main__":
    source = (PACKAGES / "archived_planners_ui.js").read_text(encoding="utf-8")
    for kind in GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
