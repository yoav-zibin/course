"""The VM keeps its write mode outside the deployed source tree."""


def ram_first_enabled(config_path):
    return config_path is not None and (
        config_path.expanduser().resolve().with_name("ram-write-back.enabled").is_file()
    )
