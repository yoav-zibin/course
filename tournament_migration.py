"""Convert the retired QA editions without replacing their brackets or wallets."""
import logging

from game_platform.query_store import retry_transaction
from game_platform.tournament import REGULAR_MINIMUM, pointer_ref

LOG = logging.getLogger(__name__)
LEGACY_RULES = "Live quality review with designated Codex test players and invited participants."


def normalize_review_editions(store):
    marker = store.ref("meta", "normalize-review-tournaments-v1")
    if (store.raw_get(marker) or {}).get("complete"):
        return

    def convert(ref):
        row = store.raw_get(ref)
        if (not row or row.get("tier") != "regular" or "live_review_ids" not in row
                or row.get("rules") != LEGACY_RULES):
            return
        if row["status"] in ("registration", "scheduled", "playing", "paused"):
            pointer = pointer_ref(store, row["code"], "regular")
            current = store.raw_get(pointer) or {}
            other = (store.raw_get(store.ref("tournaments", identity))
                     if (identity := current.get("id")) and identity != row["id"] else None)
            if other and other["status"] not in ("awarded", "cancelled"):
                LOG.warning("Keeping the current regular edition for %s", row["code"])
            else:
                store.raw_put(pointer, {**current, "id": row["id"]})
        del row["live_review_ids"]
        row.pop("rules", None)
        row["minimum"] = REGULAR_MINIMUM
        store.raw_put(ref, row)

    # Production disables single-field indexes on tournament rules. Scan
    # bounded pages by document ID, as with the membership backfill.
    after = None
    while editions := store._query("tournaments", limit=50, after=after):
        for edition in editions:
            if "live_review_ids" in (edition.to_dict() or {}):
                retry_transaction(store, lambda: convert(edition.reference))
        after = editions[-1].id
    store.raw_put(marker, {"complete": True})
