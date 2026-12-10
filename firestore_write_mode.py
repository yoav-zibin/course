"""The serving API owns writes for every configured Firestore namespace."""

from game_platform.config import load_config


def ram_first_enabled(config_path):
    return config_path is not None and load_config(config_path).firestore.enabled
