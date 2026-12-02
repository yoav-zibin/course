# Castle Rows (declarative)

A new declarative game for the class sheet row "Kingdoms": an original game with the
mechanics of Kingdoms (Reiner Knizia, 2002), for 2 to 4 players. Kingdoms is a trademark, so the
game has an original name ("Castle Rows") and original art; its description says it is based on
Kingdoms. Built by `tools/build_declarative_castlerows.py` from `castlerows.server.js` (rules) and
`castlerows.ui.js` (presentation).

## Rules (en.wikipedia.org/wiki/Kingdoms_(board_game), the sheet's link)

A 5 x 6 board over three epochs. Tiles: resources (+1 to +6), hazards (−1 to −6), two mountains,
a dragon, a gold mine and a wizard. Each player has rank-1 castles (4 with 2 players, 3 with 3, 2
with 4) and one castle each of rank 2, 3 and 4, and starts with 50 gold. At the start of each epoch
everyone secretly takes one tile. A turn: draw a tile and place it, place your own tile, or place a
castle. When the board is full, every row and column is scored separately (a mountain splits it into
two parts); a part is the sum of its tiles, a dragon cancels its resources (not its hazards) and a
gold mine doubles it; each castle earns its rank (+1 per wizard next to it) times its row part plus
its column part (can be negative). Rank-1 castles come back after each epoch; placed higher castles
are gone. Most gold after three epochs wins.

Choices where the page is silent: the board size, castle counts and 50 starting gold follow the
published game as I remember it (not checked against the rulebook); the tile mix is my own (one tile
of each value plus the five specials, 17 tiles); gold may go below zero; a player who can do nothing
passes, and if nobody can act the epoch ends.

## Computer player

Places castles where the row and column are already worth the most (saving its high castles for
later in the epoch), places good tiles next to its castles and bad ones next to rivals' (it scores
every empty square), keeps its own tile for a good spot or the end, and otherwise draws. A few
milliseconds a move.

## Presentation

Reference for look and feel (from memory, not studied live this time): Kingdoms and its digital
versions: a square board of tiles and castles, and running totals per row and column.

- Status in the player's colour, a hint, the epoch and tiles left, and each player's gold.
- The board: tiles (resources green with +value, hazards red with −value, original art for the
  mountain, dragon, gold mine and wizard), castles as ♜ with their rank in their owner's colour, and
  a pink ring on the last move.
- Under the board: what everyone would earn if the board were scored now; during a preview, the
  change in brackets.
- Your tray: castles with counts, your own tile, Draw (and the drawn tile). Tap a castle or your
  tile, then an empty square: the preview shows it there; confirm with ✓ or the same square again.
- After an epoch, its scores are shown; at the end, the richest player wins (or a shared win).

## Tests

- `tests/test_declarative_castlerows.py`: import validation, setup by player count, scoring (rows,
  columns, mountains, dragon, gold mine, wizard), every action, epoch scoring with castles coming
  back, the winner, refusals, hidden own tiles, random walks with 2 and 4 players, the computer
  beating random play quickly, the presentation (castle preview with earnings, draw and place, own
  tile, waiting player, epoch scores, end screen) and all eight languages.
- `frontends/portal/e2e/castlerows.spec.ts`: a full match against the computer on desktop and phone.
