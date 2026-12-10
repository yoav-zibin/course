"""The cosmetics sold in the token store. Ids are saved on users, so an id is never
reused or renamed.

The profile pictures set aside for the store (STORE_AVATAR_IDS in avatars.py) are sold
here as "avatar" cosmetics. A user's own picture_url (from their provider or the random
assignment) is never replaced by a purchase: the bought avatar is shown instead while
it is worn."""

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from game_platform.avatars import STORE_AVATAR_IDS
from game_platform.models import User

CosmeticKind = Literal["frame", "name_color", "avatar"]

AVATAR_PRICE = 20


@dataclass(frozen=True, kw_only=True)
class Cosmetic:
    id: str
    kind: CosmeticKind
    name: str
    price: int
    # The text color for name colors.
    color: str = ""
    # The picture for avatars.
    picture: str = ""


_MANIFEST = json.loads((Path(__file__).parent / "static/avatars/manifest.json").read_text())

_FRAMES = (
    Cosmetic(id="frame-bronze", kind="frame", name="Bronze frame", price=20),
    Cosmetic(id="frame-silver", kind="frame", name="Silver frame", price=50),
    Cosmetic(id="frame-gold", kind="frame", name="Gold frame", price=100),
)

_NAME_COLORS = (
    Cosmetic(id="name-ember", kind="name_color", name="Ember name", price=30, color="#ff7a45"),
    Cosmetic(id="name-aqua", kind="name_color", name="Aqua name", price=30, color="#4fd1c5"),
    Cosmetic(id="name-violet", kind="name_color", name="Violet name", price=30, color="#b794f4"),
)


def _avatar_name(item: dict) -> str:
    return item["animal"].capitalize()


_AVATARS = tuple(
    Cosmetic(
        id=f"avatar-{item['id']}",
        kind="avatar",
        name=_avatar_name(item),
        price=AVATAR_PRICE,
        picture="/static/avatars/" + item["file"],
    )
    for item in _MANIFEST
    if item["id"] in STORE_AVATAR_IDS
)

COSMETICS = (*_FRAMES, *_NAME_COLORS, *_AVATARS)

_BY_ID = {cosmetic.id: cosmetic for cosmetic in COSMETICS}


def find_cosmetic(cosmetic_id: str) -> Cosmetic | None:
    return _BY_ID.get(cosmetic_id)


def worn_cosmetic(user: User, kind: CosmeticKind) -> Cosmetic | None:
    """The cosmetic of [kind] that [user] is wearing, if any."""
    for cosmetic_id in user.equipped_cosmetic_ids:
        cosmetic = find_cosmetic(cosmetic_id)
        if cosmetic is not None and cosmetic.kind == kind:
            return cosmetic
    return None


def display_picture(user: User) -> str:
    """The picture other people see for [user]: the avatar they wear, else their own."""
    avatar = worn_cosmetic(user, "avatar")
    return avatar.picture if avatar is not None else user.picture_url


def merged_cosmetics(into: User, source: User) -> tuple[tuple[str, ...], tuple[str, ...], int]:
    """What the surviving account [into] holds once [source] is merged into it: the
    cosmetics it owns, the cosmetics it wears (its own wear wins for each kind), and the
    tokens refunded for a cosmetic both accounts bought, since the survivor can own it once."""
    owned = tuple(dict.fromkeys((*into.owned_cosmetic_ids, *source.owned_cosmetic_ids)))
    taken = {_kind_of(worn) for worn in into.equipped_cosmetic_ids}
    worn = tuple(dict.fromkeys((
        *into.equipped_cosmetic_ids,
        *(item for item in source.equipped_cosmetic_ids if _kind_of(item) not in taken),
    )))
    refund = sum(
        cosmetic.price
        for cosmetic_id in source.owned_cosmetic_ids
        if cosmetic_id in into.owned_cosmetic_ids
        and (cosmetic := find_cosmetic(cosmetic_id)) is not None
    )
    return owned, worn, refund


def _kind_of(cosmetic_id: str) -> str | None:
    cosmetic = find_cosmetic(cosmetic_id)
    return cosmetic.kind if cosmetic is not None else None


def worn_frame_id(user: User) -> str:
    frame = worn_cosmetic(user, "frame")
    return frame.id if frame is not None else ""


def worn_name_color(user: User) -> str:
    name_color = worn_cosmetic(user, "name_color")
    return name_color.color if name_color is not None else ""
