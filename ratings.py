"""Elo ratings for server-authoritative multiplayer matches."""

from fractions import Fraction

from game_platform.models import Match


INITIAL_RATING = 1500
K_FACTOR = 32


def merge_ratings(first: dict[str, int], second: dict[str, int]) -> dict[str, int]:
    """Keep the highest recorded rating for each game played by either account."""
    merged = dict(first)
    for game, rating in second.items():
        merged[game] = max(rating, merged.get(game, rating))
    return merged


def split_payout_order(
    match: Match, recipients: set[int], *, rank_without_tokens: bool = False,
) -> dict[int, int | Fraction]:
    """Order players by cumulative payout, before rounding an equal split."""
    payouts: dict[int, int | Fraction] = dict(match.token_payouts or {})
    share = Fraction(match.token_pot, len(recipients))
    if not match.token_pot and not any(payouts.values()) and rank_without_tokens:
        share = Fraction(1)
    for index in recipients:
        payouts[index] = payouts.get(index, 0) + share
    return payouts


def result_order(
    match: Match, payout_order: dict[int, int | Fraction] | None = None,
) -> dict[int, int | Fraction] | None:
    """Higher values place ahead of lower values, with omitted seats at zero."""
    if match.outcome is not None:
        kind = match.outcome["kind"]
        if kind == "win":
            return {index: 1 for index in match.outcome["winner_indices"]}
        return {} if kind == "draw" else None
    payouts = match.token_payouts if payout_order is None else payout_order
    return payouts if payouts and any(payouts.values()) else None


def updated_ratings(
    before: dict[int, int], order: dict[int, int | Fraction],
) -> dict[int, int]:
    """Average the pairwise Elo changes so the K-factor is per match."""
    after = {}
    for index, rating in before.items():
        change = 0.0
        place = order.get(index, 0)
        for opponent, opponent_rating in before.items():
            if index == opponent:
                continue
            other_place = order.get(opponent, 0)
            score = 1 if place > other_place else 0 if place < other_place else 0.5
            expected = 1 / (1 + 10 ** ((opponent_rating - rating) / 400))
            change += score - expected
        after[index] = rating + round(K_FACTOR * change / (len(before) - 1))
    return after
