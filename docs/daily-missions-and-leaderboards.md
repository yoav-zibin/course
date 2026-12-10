# Daily missions, streaks and leaderboards

Rules live in [`engagement.py`](../engagement.py); the server records progress in
`service.py` and the Portal shows it with `frontends/portal/src/ui/Daily.tsx`.

## Missions

Days are UTC calendar days, the same boundary as the daily login reward. Nothing
needs two players online at once.

| Mission | Target | Tokens |
| --- | --- | --- |
| Make moves in any match | 5 | 0 |
| Win against the computer | 1 | 0 |
| Make moves in multiplayer matches | 3 | 1 |
| Make a move in a match with a friend | 1 | 0 |
| Win a multiplayer match | 1 | 1 |

- Finishing all five missions in a day adds a bonus of 2 tokens, provided both
  multiplayer missions were paid.
- Tokens (at most 4 a day with the bonus) go only to verified accounts whose opponents are all
  verified accounts. They are outside the 100-token free login cap and are
  recorded as `mission_reward` movements.
- A win counts only after at least 4 moves, so instant resignations earn nothing.
- Computer and pass-and-play matches count when they sync. Their rules run on the
  player's device, so they never pay tokens. Moves played offline count on the day
  they sync.
- Joining someone's invite makes the two accounts friends.

## Streaks

- A day joins the streak when any mission is finished and the player made a move
  that day. A win that lands while they are away does not extend it by itself.
- A freeze covers one missed day and is used automatically. Players hold at most
  2, earn one for every 7 days of streak, or buy one for 10 tokens.
- A lost streak can be bought back for 30 tokens for 3 days after the first
  missed day.
- Guests build streaks and earn freezes, but have no tokens to spend.

## Leaderboards

`GET /games/{id}/leaderboard` ranks players by their Elo rating for that game
after 5 rated (multiplayer) matches, showing the top 50 and the caller's place.

- Rated-match counts start at zero when this ships: earlier matches kept a rating
  but no count, so existing players play 5 more before they appear.
- Each game's ranking is one document holding at most 200 rows, so no new index
  is needed. A player below that cut reappears after their next rated match.

## Weekly mission points

- One point per mission finished, so at most 35 a week. Weeks start Monday (UTC).
- Equal points: each point remembers how long after midnight (UTC) it was earned,
  and the smaller total ranks first. Midnight UTC is evening in the Americas, so
  this favours players who are awake just after it.
- `GET /leaderboards/weekly` returns the top 50 of everyone and, when signed in,
  the caller among their friends. Blocked accounts are left out.
- Points include computer matches, which run on the player's device, so the
  board carries no reward.
- The site's ranking is one document per week, written when someone finishes a
  mission. Revisit if that becomes more than about one write a second.

## API

| Request | Result |
| --- | --- |
| `GET /users/me/daily` | missions, streak, freezes and prices |
| `POST /users/me/daily/freeze` | buy a freeze |
| `POST /users/me/daily/revive` | buy back a lost streak |
| `GET /games/{id}/leaderboard` | ranking and the caller's standing |
| `GET /leaderboards/weekly` | this week's mission points, everyone and friends |
