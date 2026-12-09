"""Cosmetic avatars: independent of seeded gameplay randomness."""
import json
import secrets
from pathlib import Path

_CATALOG = json.loads((Path(__file__).parent / "static/avatars/manifest.json").read_text())

# Profile pictures kept back for the token store: they are never handed out at random,
# and the store is the only way to get them (see cosmetics.py).
STORE_AVATAR_IDS = (
    "puppy-natural-classic-happy",
    "bird-ocean-party-hat-happy",
    "cat-lilac-flower-happy",
    "bunny-sage-bow-tie-happy",
    "fox-apricot-head-bow-happy",
    "bear-natural-classic-open",
    "panda-ocean-party-hat-open",
    "frog-lilac-flower-open",
    "penguin-sage-bow-tie-open",
    "otter-apricot-head-bow-open",
)
USER_AVATARS = tuple(
    "/static/avatars/" + item["file"]
    for item in _CATALOG
    if item["kind"] == "user" and item["id"] not in STORE_AVATAR_IDS
)
STORE_AVATARS = tuple(
    "/static/avatars/" + item["file"]
    for item in _CATALOG
    if item["id"] in STORE_AVATAR_IDS
)
COMPUTER_AVATARS = tuple("/static/avatars/" + item["file"] for item in _CATALOG if item["kind"] == "computer")

def random_user_avatar() -> str:
    return secrets.choice(USER_AVATARS)

def computer_avatar(identity: str) -> str:
    index = sum(ord(char) for char in identity)
    return COMPUTER_AVATARS[index % len(COMPUTER_AVATARS)]


def user_avatar(picture_url: str) -> str:
    """Keep an assigned catalog avatar, store pictures included; replace provider or
    missing pictures once."""
    if picture_url in USER_AVATARS or picture_url in STORE_AVATARS:
        return picture_url
    return random_user_avatar()
