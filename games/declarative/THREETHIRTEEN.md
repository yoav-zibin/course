# Three Thirteen (declarative)

A new declarative game (class sheet row "Three Thirteen"), rummy for 2 to 6 players. Built by
`tools/build_declarative_threethirteen.py` from `threethirteen.server.js` (rules) and
`threethirteen.ui.js` (presentation). Three Thirteen is a traditional game with no owner, so it
keeps its name.

## Rules (en.wikipedia.org/wiki/Three_thirteen, the sheet's link)

Two decks without jokers, eleven rounds dealing 3 up to 13 cards. The wild rank equals the number
of cards dealt (threes in round 1 … kings in round 11); wild cards stand for any card, any number of
them. A turn: draw from the stock or the discard pile, then discard. A set is three or more of a
rank, or a run of three or more in one suit (ace low). When your remaining cards all form sets after
your discard you go out, and everyone else gets one last turn. Cards outside sets score their value
(A 1, number cards their number, J 11, Q 12, K 13). Lowest total after eleven rounds wins.

Choices where the page is silent or lists variants (also in the server's header): the base rules
(ace low, no jokers, no going-out bonus); the game arranges each hand into the sets that leave the
fewest points, so there is no meld-building step and going out is detected when you discard; 2 to
6 players (the sheet says up to 10, but two decks cannot deal 13 cards to more than 7); an empty
stock is refilled from the discard pile.

## Computer player

Takes the discard only when it joins a set and lowers its score; otherwise draws. Throws away the
highest-scoring card that is in no set, keeps wild cards, and when everything is in sets finds the
discard that lets it go out. A few milliseconds a move (the hand arrangement is an exhaustive
search over sets with memoisation).

## Presentation

Reference for look and feel (from memory, not studied live this time): Three Thirteen / rummy
apps that sort your hand into melds automatically, with the wild card of the round highlighted.

- Status, a hint (what to do; yellow when someone went out and it is everyone's last turn), the
  round with cards dealt, the wild card, and everyone's total.
- The other players' names and card counts (and who went out); stock and discard pile; what the
  last player did; at the start of a round, the previous round's scores.
- Your hand, always arranged: each set underlined (lime and blue in turn, so sets stand apart), then the cards that still count; the
  title says how many points they make (or that you can go out). Wild cards are purple.
- Tap the stock or the discard to draw; to discard, tap a card (it rises), then ✓ or the same card.
- End: the lowest total wins (or a shared win).

The playing-card art and selection rings are shared with Carioca
(`card_piece_types` / `card_assets` in `tools/build_declarative_carioca.py`).

## Tests

- `tests/test_declarative_threethirteen.py`: import validation, deal sizes and wild cards, the best
  arrangement (groups, runs, wild cards, ace low, a 13-card hand), drawing, going out and the last
  turns, round scoring, the winner, refusals, hidden hands, random walks with 2 and 6 players, the
  computer beating random play within the time limit, the presentation (draw buttons, wild line,
  arranged hand, discard both ways, going-out banner, round scores, end screen) and all eight
  languages.
- `frontends/portal/e2e/threethirteen.spec.ts`: a full 11-round match against the computer on
  desktop and phone.
