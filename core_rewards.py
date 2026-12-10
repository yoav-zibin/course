"""Core rewards: streaks, daily challenges, the reasoned token ledger,
leaderboards and the store v1 catalog.

Recreation note: this module rebuilds the core bundle design on top of the
platform that already exists on current main. Token movements were already
reasoned (see models.TokenMovement); this module adds the source dimension
and deterministic, idempotent entry ids, plus the reward rules that mint
and spend through that ledger.

Rules pinned by the design:
- Guests and staked matches never mint new tokens. Competitive stats,
  streaks and challenge progress still accrue for them; a guest who later
  verifies backfills the minting they missed.
- Winners are derived, never stored on the match: the seat named by
  state["winner"] (the MatchResultOut logic in schemas.py), falling back to
  the recorded outcome winner indices. Only finished matches with at least
  two human seats count competitively.
- Days are America/New_York calendar days. The rest of the repo is UTC
  only; reward days are the one place that uses the New York zone.
"""

import datetime as dt
import hashlib
from dataclasses import dataclass
from zoneinfo import ZoneInfo

from game_platform.avatars import STORE_AVATARS, USER_AVATARS
from game_platform.models import Match, User

NEW_YORK = ZoneInfo("America/New_York")

WIN_REWARD_TOKENS = 5
CHALLENGE_REWARD_TOKENS = 5
DAILY_GRANT_TOKENS = 10
DAILY_GRANT_LIFETIME_CAP = 100
AVATAR_PRICE_TOKENS = 25

CATALOG_AVATARS = tuple(dict.fromkeys((*USER_AVATARS, *STORE_AVATARS)))


def day_ny(moment: dt.datetime) -> str:
    """The America/New_York calendar day containing [moment], as ISO text."""
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=dt.timezone.utc)
    return moment.astimezone(NEW_YORK).date().isoformat()


def ledger_entry_id(user_id: str, reason: str, source: str) -> str:
    """The deterministic id of a ledger entry: sha256(user|reason|source).

    The same reward or purchase, replayed, produces the same id, and the
    insert-only ledger then refuses or absorbs the duplicate instead of
    paying twice.
    """
    return hashlib.sha256(f"{user_id}|{reason}|{source}".encode("utf-8")).hexdigest()


def winner_seat_indices(match: Match) -> tuple[int, ...]:
    """The winning seat indices of a finished match, derived from its state.

    Mirrors schemas.MatchResultOut: state["winner"] may name a player id,
    whose seat wins. The recorded outcome (built from the same logic result)
    is the fallback when the state names no winner.
    """
    state = match.state
    if isinstance(state, dict):
        winner = state.get("winner")
        if isinstance(winner, str):
            seat = match.seat_of_player_id(winner)
            if seat is not None:
                return (seat.player_index,)
        elif isinstance(winner, int) and not isinstance(winner, bool):
            return (winner,)
    outcome = match.outcome or {}
    indices = outcome.get("winner_indices")
    if outcome.get("kind") == "win" and isinstance(indices, list):
        return tuple(index for index in indices if isinstance(index, int))
    return ()


def is_competitive_finish(match: Match) -> bool:
    """Whether a match counts for competitive stats and rewards: finished,
    at least two human seats, and a derivable winner."""
    if match.status != "over" or match.end_reason != "finished":
        return False
    humans = [seat for seat in match.seats if seat.kind == "human" and seat.user_id]
    return len(humans) >= 2 and bool(winner_seat_indices(match))


def human_seat_users(match: Match) -> tuple[str, ...]:
    return tuple(
        seat.user_id for seat in match.seats
        if seat.kind == "human" and seat.user_id is not None
    )


@dataclass(frozen=True, kw_only=True)
class ChallengeDefinition:
    id: str
    name: str
    target: int
    reward: int = CHALLENGE_REWARD_TOKENS


CHALLENGES: tuple[ChallengeDefinition, ...] = (
    ChallengeDefinition(id="win-1", name="Win 1 game today", target=1),
    ChallengeDefinition(id="play-3-games", name="Play 3 different games today", target=3),
    ChallengeDefinition(id="keep-streak", name="Keep your streak: play on a second day in a row", target=1),
)
CHALLENGE_BY_ID = {challenge.id: challenge for challenge in CHALLENGES}


@dataclass(frozen=True, kw_only=True)
class StoreItem:
    id: str
    kind: str
    name: str
    price: int
    picture: str = ""


def _avatar_item_id(picture: str) -> str:
    stem = picture.rsplit("/", 1)[-1].removesuffix(".png")
    return f"avatar-{stem}"


STORE_CATALOG: tuple[StoreItem, ...] = (
    *(
        StoreItem(
            id=_avatar_item_id(picture),
            kind="avatar",
            name="Avatar " + picture.rsplit("/", 1)[-1].removesuffix(".png").replace("-", " "),
            price=AVATAR_PRICE_TOKENS,
            picture=picture,
        )
        for picture in STORE_AVATARS
    ),
    StoreItem(id="frame-bronze", kind="frame", name="Bronze frame", price=20),
    StoreItem(id="frame-silver", kind="frame", name="Silver frame", price=50),
    StoreItem(id="frame-gold", kind="frame", name="Gold frame", price=100),
    StoreItem(id="frame-platinum", kind="frame", name="Platinum frame", price=150),
)
STORE_ITEM_BY_ID = {item.id: item for item in STORE_CATALOG}


def updated_streak(user: User, *, today: str) -> tuple[int, str | None, int]:
    """The streak fields after playing on New York day [today].

    Lazy update only: no cron. Playing again on the same day changes
    nothing; playing the day after the last play day extends the streak;
    any wider gap restarts it at 1.
    """
    if user.streak_last_play_day == today:
        return user.streak_count, user.streak_last_play_day, user.streak_best
    yesterday = (dt.date.fromisoformat(today) - dt.timedelta(days=1)).isoformat()
    count = user.streak_count + 1 if user.streak_last_play_day == yesterday else 1
    return count, today, max(user.streak_best, count)
