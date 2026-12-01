"""Rebuild the four-by-four archived Dots and Boxes board."""
import json

from game_platform.tools.build_edge_games import DEST, specification


def main():
    path = DEST / "dots_boxes_3x3.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    package["declarative_ui"] = specification(
        "dots_boxes", dots=4, words=package["declarative_ui"]["strings"],
    )
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
