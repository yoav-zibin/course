"""Daily missions, streaks and per-game leaderboard rules.

Pure functions over the small JSON state kept on a user, so every storage mode
saves it with the account and the rules can be tested without a server. Days are
UTC calendar days, the same boundary as the daily login reward.

Players are expected to play asynchronously, so no mission needs anyone else to
be online, and a missed day can be covered by a streak freeze or bought back.
"""

import datetime as dt

# Mission id, target and token reward. Only games against other people pay, and
# only to verified accounts: single-player matches run on the player's device and
# have no token authority (docs/match-kinds.md).
MISSIONS = (
    ("moves", 5, 0),
    ("computer_win", 1, 0),
    ("people_moves", 3, 1),
    ("friend_move", 1, 0),
    ("people_win", 1, 1),
)
FREEZE_PRICE = 10          # one day's login reward
REVIVE_PRICE = 30          # three days' worth
MAX_FREEZES = 2
FREEZE_EVERY_DAYS = 7      # a free freeze for each week of streak
REVIVE_WINDOW_DAYS = 3     # after the first missed day
# A won match shorter than this counts for nothing, so an instant resignation
# cannot be traded between accounts.
MIN_MOVES_FOR_WIN = 4

# Leaderboards: a player appears once their placement matches are done.
PLACEMENT_MATCHES = 5
LEADERBOARD_STORED = 200
LEADERBOARD_SHOWN = 50


def _day(value: str) -> dt.date:
    return dt.date.fromisoformat(value)


def roll(state: dict | None, today: dt.date) -> dict:
    """The state as it stands on [today]: progress reset on a new day, missed days
    covered by freezes or the streak set aside as revivable."""
    state = dict(state or {})
    for key, default in (("streak", 0), ("best", 0), ("freezes", 0), ("lost", 0),
                         ("last_day", None), ("lost_day", None)):
        state.setdefault(key, default)
    if state.get("day") != today.isoformat():
        state.update(day=today.isoformat(), progress={}, done=[])
    yesterday = today - dt.timedelta(days=1)
    if state["streak"] and state["last_day"] and _day(state["last_day"]) < yesterday:
        last = _day(state["last_day"])
        missed = (yesterday - last).days
        if state["freezes"] >= missed:
            state["freezes"] -= missed
            state["last_day"] = yesterday.isoformat()
        else:
            state["lost"] = state["streak"]
            state["lost_day"] = (last + dt.timedelta(days=1)).isoformat()
            state["streak"] = 0
    if state["lost"] and (today - _day(state["lost_day"])).days > REVIVE_WINDOW_DAYS:
        state.update(lost=0, lost_day=None)
    return state


def record(state: dict | None, today: dt.date, events: dict[str, int]) -> tuple[dict, int]:
    """Add mission progress. Returns the new state and the tokens newly earned.

    A day joins the streak once any mission is complete and the player has made a
    move that day: a win that lands while they are away does not count by itself.
    """
    state = roll(state, today)
    progress, done = dict(state["progress"]), list(state["done"])
    earned = 0
    for mission, target, reward in MISSIONS:
        amount = events.get(mission, 0)
        if amount <= 0 or mission in done:
            continue
        progress[mission] = min(target, progress.get(mission, 0) + amount)
        if progress[mission] >= target:
            done.append(mission)
            earned += reward
    state.update(progress=progress, done=done)
    moved = progress.get("moves", 0) > 0
    if done and moved and state["last_day"] != today.isoformat():
        state["streak"] += 1
        state["last_day"] = today.isoformat()
        state["best"] = max(state["best"], state["streak"])
        if state["streak"] % FREEZE_EVERY_DAYS == 0:
            state["freezes"] = min(MAX_FREEZES, state["freezes"] + 1)
    return state, earned


def revivable(state: dict) -> bool:
    return bool(state["lost"])


def revive(state: dict | None, today: dt.date) -> dict:
    """Restore the lost streak, keeping any days earned since. Raises ValueError."""
    state = roll(state, today)
    if not revivable(state):
        raise ValueError("there is no streak to revive")
    state["streak"] += state["lost"]
    state["best"] = max(state["best"], state["streak"])
    if state["last_day"] != today.isoformat():
        state["last_day"] = (today - dt.timedelta(days=1)).isoformat()
    state.update(lost=0, lost_day=None)
    return state


def add_freeze(state: dict | None, today: dt.date) -> dict:
    state = roll(state, today)
    if state["freezes"] >= MAX_FREEZES:
        raise ValueError("you already hold the most streak freezes")
    state["freezes"] += 1
    return state


def view(state: dict | None, today: dt.date) -> dict:
    """What the player sees; reading never changes the stored state."""
    state = roll(state, today)
    until = None
    if state["lost"]:
        until = (_day(state["lost_day"]) + dt.timedelta(days=REVIVE_WINDOW_DAYS)).isoformat()
    return {
        "day": today.isoformat(),
        "streak": state["streak"],
        "best_streak": state["best"],
        "counted_today": state["last_day"] == today.isoformat(),
        "freezes": state["freezes"],
        "max_freezes": MAX_FREEZES,
        "freeze_price": FREEZE_PRICE,
        "lost_streak": state["lost"],
        "revive_until": until,
        "revive_price": REVIVE_PRICE,
        "missions": [{
            "id": mission, "target": target, "reward": reward,
            "progress": state["progress"].get(mission, 0), "done": mission in state["done"],
        } for mission, target, reward in MISSIONS],
    }


def merge(first: dict | None, second: dict | None) -> dict:
    """When two accounts become one, keep the longer streak and the freezes."""
    first, second = dict(first or {}), dict(second or {})
    if not first or not second:
        return first or second
    keep, other = sorted((first, second), key=lambda s: (s.get("streak", 0), s.get("best", 0)), reverse=True)
    keep["best"] = max(keep.get("best", 0), other.get("best", 0))
    keep["freezes"] = min(MAX_FREEZES, max(keep.get("freezes", 0), other.get("freezes", 0)))
    return keep


def ranked(entries: list[dict], user_id: str, rating: int, matches: int) -> list[dict]:
    """A leaderboard with [user_id]'s new rating in place, best first. Ties go to
    whoever has played more rated matches."""
    rows = [row for row in entries if row["user_id"] != user_id]
    if matches >= PLACEMENT_MATCHES:
        rows.append({"user_id": user_id, "rating": rating, "matches": matches})
    rows.sort(key=lambda row: (-row["rating"], -row["matches"], row["user_id"]))
    return rows[:LEADERBOARD_STORED]
