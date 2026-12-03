"""Compile the standalone Pandemic Legacy board into its authored package."""
import json
import re

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

CITIES = "atlanta chicago london paris madrid lagos cairo mumbai"
COLORS = ("#f5aca3", "#acd6fd", "#f3d480", "#d3c5eb")


def rebuild(package):
    strings = package["declarative_ui"]["strings"]
    server = re.sub(r"//[^\n]*", "", package["server_code"])
    adjacency = json.loads(re.sub(r",\s*]", "]", re.search(r"const ADJ = (\[.*?\]);", server, re.S)[1]))
    data = {
        "nodes": ["city_" + city for city in CITIES.split()],
        "edges": [(a, b) for a, row in enumerate(adjacency) for b in row if a < b],
        "diseases": json.loads(re.search(r"const DISEASE_OF = (\[.*?\]);", server)[1]),
    }
    types = {
        "city": tile(85, 41, "#eff3ed", 16),
        "reachable": tile(94, 54, "#82e8cc", 16),
        "current": tile(94, 54, "#eac97f", 16),
        "reachable_cure": tile(108, 44, "#82e8cc", 16),
        "pawn": tile(19, 19, "#fbe7b0", 13, "circle"),
        "station": tile(20, 20, "#fbe7b0", 16),
    }
    for index, color in enumerate(COLORS):
        types[f"disease_{index}"] = tile(26, 22, color, 15)
        types[f"progress_{index}"] = tile(99, 34, color, 16)
        types[f"card_{index}"] = tile(99, 27, color, 13)
    viewport = {"width": 460, "height": 647, "camera_controls": True}
    source = (PACKAGES / "pandemic_legacy_ui.js").read_text(encoding="utf-8")
    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": viewport,
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 460, "height": 647,
             "color": "#182f36", "line_color": "#182f36"},
            {"id": "map", "kind": "zone", "x": 7, "y": 120, "width": 446, "height": 302,
             "color": "#29474e", "line_color": "#54747a"},
        ],
        "piece_types": types,
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(data)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    path = PACKAGES / "pandemic_legacy.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    package["declarative_ui"] = rebuild(package)
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
