# Walled Meadows (based on Carcassonne)

A declarative edition of Carcassonne (Klaus-Jürgen Wrede, Hans im Glück, 2000)
for 2 to 5 players, with an original name, tile art, followers and text. Built
by `tools/build_declarative_walledmeadows.py` from `walledmeadows.server.js`
(rules) and `walledmeadows.ui.js` (presentation).

## Rules

See the [Hans im Glück / Z-Man base rulebook][base-rules] and the
[farmer supplement][farmers]. This edition includes farmers with the base
tile set. The River and Abbot mini-expansions are omitted. The
[Complete Annotated Rules (CAR v7.3)][annotated-rules] document the tile
set and its standard-edition history.

- 72 land tiles including the start tile (a city edge with a straight road),
  which begins face up; the rest are shuffled face down. Each player has 7
  followers (the 8th marks the score in the physical game).
- Turn: draw a tile and place it touching the map so every touching edge
  matches (city, road, meadow); it may be turned. A tile that fits nowhere is
  set aside and another is drawn.
- Then the player may place one follower on a city, road, meadow or cloister of
  that tile, but not on a feature that already has a follower anywhere along
  it.
- Finished features score at once: a city 2 per tile and 2 per shield, a road 1
  per tile, a cloister with all 8 neighbours 9. The player with the most
  followers on it scores; tied players all score. Those followers return.
  (Meadow followers stay to the end.)
- End, when the tiles run out: unfinished cities score 1 per tile and shield,
  unfinished roads 1 per tile, unfinished cloisters 1 plus 1 per neighbour, and
  each meadow 3 per finished city it touches (current rules: every meadow
  scores its cities separately), always for the majority.
- Most points wins; a tie is a shared win.

### Tile data

The rulebooks show the tiles only as pictures. The tile list was checked
against two independent sources that agree on all 24 types and the 72 total:

| What | Source |
| --- | --- |
| Tile counts | <https://github.com/wingedsheep/carcassonne> (`tile_sets/base_deck.py`) |
| Tile counts and full tile structure (sides, linked cities and meadow halves, shields, cloisters) | <https://github.com/DinnerBuffet/TTSCarcassonne> (`tile_data/base (v2)`, one file per physical tile) |
| Total of 72, start tile | CAR v7.3 (above) |

One difference: the city running across two opposite sides has a shield on 2
of its 3 copies in wingedsheep and on 1 in the TTS data. A BoardGameGeek thread
(<https://boardgamegeek.com/thread/3266598/variant-of-the-base-game-with-9-shields>)
explains that some newer printings show 9 shields while the rules describe 10;
this game follows the rules (10 shields).

The tiles are written in this game's own format (edges, cities, roads, meadow
half-edges, follower spots). A check script compared every one of the 72 TTS
tiles, in every rotation, with the 24 types here: all match.

## Sources and originality

The projects above, and Ty's "Carcassonne: The River" on buildplay.fun, were
used only as references for rules, data and design ideas; no code, art or text
was copied. From Ty's River version the ideas reused are turning a tile's edges
by quarter turns, finding the facing edge of a neighbour, joining connected
features with a flood fill, and majority scoring. His version uses one feature
per edge kind on a fixed 7×7 board, so the engine here (separate cities and
roads on one tile, meadow halves, shields, cloisters, meadow scoring, an
unbounded map, a hidden deck) is written from scratch.

## Computer player

One move ahead: every place, turn and follower choice is scored by the points
it earns at once plus an estimate of what each open feature with followers is
worth to each player, minus the best opponent's share, plus a value for keeping
followers until late in the game. It reuses one board analysis per place and
turn, so a move takes about 25 ms (well under the platform's 0.1 s limit) and
it beats random play every game in the tests.

## Presentation

Reference for look and feel: JCloisterZone (<https://jcloisterzone.com>), the
long-running open-source Carcassonne with computer players. There is no hosted
web version and its client is a desktop app, so it was studied from its project
pages only, not run. The ideas used, common to digital versions of the game:
glowing legal squares, a ghost of the tile where it will go, follower spots on
the tile just placed, and a score line with followers left.

- The preview tile, rotation buttons and **Place tile** control sit above the
  map. Select a glowing square to preview the placement. The preview marks
  vacant features where you can leave a follower. Select the same marker or
  **No follower** to clear a follower choice before placing the tile.
- Large maps show directional arrows and count legal spots beyond the visible
  area. Each new turn opens with a legal square in view. Panning leaves the
  tile draft intact, and the frame marks the last accepted placement.
- The score row shows how many points each seat gained on the latest turn.
  A scored finish shows the winner or shared winners and each seat's final
  scoring breakdown. After an early finish, the portal shows the result.

[base-rules]: https://cdn.svc.asmodee.net/production-zman/uploads/2024/09/carcassonne_v3_rulesheet_en-1.pdf
[farmers]: https://cdn.svc.asmodee.net/production-zman/uploads/2024/09/carcassonne_v3_supplement_en.pdf
[annotated-rules]: https://www.dover.nh.gov/Assets/government/city-operations/library/borrow/library-of-things/carcassonne-rules.pdf

## Tests

- `tests/test_declarative_walledmeadows.py`: import validation and size limits,
  the tile distribution and structure, setup and the hidden deck, edge matching,
  finished cities (with the follower returning), roads closed by junctions, a
  surrounded cloister, shields and meadows in the final count, shared cities,
  occupied features and empty supply, turn checks, random walks, computer
  strength and speed, the presentation (a full turn, waiting players, the map
  window, the end screen) and all eight languages.
- `frontends/portal/e2e/walledmeadows.spec.ts`: a full game against the
  computer in the real portal on desktop and phone, turning the tile with ↻ and
  with the host's rotate tool, and placing followers.
