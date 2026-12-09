"""Mark checks of individual games for the routine platform CI selection."""

import pytest


TIC_TAC_TOE = {"tictactoe", "tic_tac_toe_4x4", "tic_tac_toe_4x5", "ultimate_tic_tac_toe"}


def game_marks(kind):
    return () if kind in TIC_TAC_TOE else pytest.mark.game_specific


def game_cases(kinds):
    return [pytest.param(kind, marks=game_marks(kind)) for kind in kinds]
