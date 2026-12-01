"""Public catalog shared by the Portal's curated and recently played rows."""

import json
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from functools import lru_cache
from pathlib import Path

from game_platform.models import Game

NEW_GAMES_CATEGORY = "new"
NEW_GAMES_WINDOW = timedelta(days=7)


@dataclass(frozen=True)
class GameCategory:
    id: str
    title: str
    game_ids: tuple[str, ...]


@lru_cache(maxsize=1)
def game_categories() -> tuple[GameCategory, ...]:
    manifest = Path(__file__).with_name("game_carousels.json")
    return tuple(
        GameCategory(row["id"], row["title"], tuple(row["games"]))
        for row in json.loads(manifest.read_text(encoding="utf-8"))
    )


@dataclass(frozen=True)
class GameCatalog:
    games: dict[str, Game]
    rows: dict[str, tuple[str, ...]]

    def without_game(self, game_id: str) -> "GameCatalog":
        """Remove a hidden/deleted game from every row without a storage read."""
        if game_id not in self.games:
            return self
        return GameCatalog(
            {key: game for key, game in self.games.items() if key != game_id},
            {key: tuple(item for item in ids if item != game_id)
             for key, ids in self.rows.items()},
        )

    def category_ids(self, category: str, *, now: datetime) -> tuple[str, ...]:
        cutoff = now - NEW_GAMES_WINDOW

        def is_new(game_id: str) -> bool:
            return cutoff < self.games[game_id].created_at <= now

        if category != NEW_GAMES_CATEGORY:
            return tuple(game_id for game_id in self.rows[category] if not is_new(game_id))
        newest = sorted(
            (game_id for game_id in self.games if is_new(game_id)),
            key=lambda game_id: (self.games[game_id].created_at, game_id),
            reverse=True,
        )
        return tuple(newest)

    @classmethod
    def build(cls, games):
        playable = {
            game.id: replace(
                game, code="", server_code=None,
                import_package={
                    "declarative_ui": {},
                    "images": bool((game.import_package or {}).get("images")),
                },
            )
            for game in games
            if game.is_declarative and game.published and not game.deleted
        }
        remaining = set(playable)
        rows = {}
        for row in game_categories():
            ids = tuple(game_id for game_id in row.game_ids if game_id in remaining)
            rows[row.id] = ids
            remaining.difference_update(ids)
        unassigned = sorted(
            (playable[game_id] for game_id in remaining),
            key=lambda game: (game.name.casefold(), game.id),
        )
        rows["miscellaneous"] += tuple(game.id for game in unassigned)
        return cls(playable, rows)
