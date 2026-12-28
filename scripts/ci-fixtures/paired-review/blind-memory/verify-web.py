"""Admit just the exact official historical Portal artifact into scratch."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path, PurePosixPath
import re
import stat
import sys
import tarfile
import zipfile

PINS = Path(__file__).with_name("web-pins.json")
BUNDLE = "portal-web.tar.gz"
ENTRY_PREFIX = "/static/app/"


def digest(data):
    return sha256(data).hexdigest()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def canonical_tree(members):
    return digest(json.dumps(members, sort_keys=True, separators=(",", ":")).encode())


def main():
    metadata, archive, target = map(Path, sys.argv[1:])
    pins = json.loads(PINS.read_bytes())
    official = json.loads(metadata.read_bytes())
    run = official["workflow_run"]
    require(official["id"] == pins["artifact_id"] and official["name"] == "BuildPlay-web"
            and official["digest"] == "sha256:" + pins["archive_sha256"]
            and official["size_in_bytes"] == pins["archive_bytes"] and official["expired"] is False
            and run["id"] == pins["source_run"] and run["head_branch"] == "main"
            and run["head_sha"] == pins["revision"] and run["repository_id"] == 1403659887
            and run["head_repository_id"] == 1403659887,
            "Incorrect official historical workflow artifact metadata")
    require(not target.exists() and target.parent.is_dir(), "Expected fresh app destination")
    require(archive.stat().st_size == pins["archive_bytes"], "Official web ZIP size mismatch")
    raw = archive.read_bytes()
    require(digest(raw) == pins["archive_sha256"], "Official web ZIP digest mismatch")
    with zipfile.ZipFile(BytesIO(raw)) as package:
        require(package.namelist() == [BUNDLE], "Unexpected ZIP members")
        info = package.getinfo(BUNDLE)
        file_type = stat.S_IFMT(info.external_attr >> 16)
        require(file_type in (0, stat.S_IFREG) and 0 < info.file_size < 15_000_000,
                "Unexpected ZIP payload type or size")
        compressed_tar = package.read(info)

    expected = pins["expected_fresh_members"]
    require(len(expected) == 39 and canonical_tree(expected) == pins["fresh_tree_sha256"],
            "Reviewed current-entry tree pin changed")
    seen = set()
    verified = {}
    running_size = 0
    with tarfile.open(fileobj=BytesIO(compressed_tar), mode="r|gz") as tar:
        for item in tar:
            path = PurePosixPath(item.name)
            require(not path.is_absolute() and path.parts[:1] == ("app",)
                    and ".." not in path.parts and item.name.rstrip("/") == path.as_posix(),
                    "Unsafe or noncanonical web archive path")
            require(path not in seen, "Duplicate web archive member")
            require(len(seen) < 256, "Unexpected web archive size")
            seen.add(path)
            relative = PurePosixPath(*path.parts[1:])
            name = relative.as_posix()
            if item.isdir():
                require(name == "." or any(member.startswith(name + "/") for member in expected),
                        "Unexpected app directory")
                continue
            require(item.isreg() and name in expected and 0 <= item.size <= 10_000_000,
                    "Unexpected archive member type, name, or size")
            running_size += item.size
            require(running_size <= 15_000_000, "App uncompressed byte bound exceeded")
            member = tar.extractfile(item)
            require(member is not None, "Unreadable app file")
            data = member.read(item.size + 1)
            require(len(data) == item.size and digest(data) == expected[name], "App member SHA mismatch")
            verified[name] = data
    require(set(verified) == set(expected) and digest(verified["entry.json"]) == pins["entry_sha256"],
            "Incomplete fresh app tree")
    entry = json.loads(verified["entry.json"])
    for script in entry["scripts"] + entry["chunks"] + entry["styles"]:
        require(isinstance(script, str) and script.startswith(ENTRY_PREFIX)
                and script.removeprefix(ENTRY_PREFIX) in verified
                and re.fullmatch(r"[A-Za-z0-9_./-]+", script), "Unbound current entry script")
    require(bool(entry["scripts"]), "Current entry scripts missing")
    version = json.loads(verified["version.json"])
    require(version["commit"] == pins["revision"], "Unexpected exact Portal version")
    target.mkdir(mode=0o700)
    for name, data in verified.items():
        destination = target / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        with destination.open("xb") as output:
            output.write(data)
    restored = {member.relative_to(target).as_posix(): digest(member.read_bytes())
                for member in target.rglob("*") if member.is_file() and not member.is_symlink()}
    require(restored == expected, "On-disk fresh web tree mismatch")
    print(json.dumps({"official_source_run": pins["source_run"], "artifact_id": pins["artifact_id"],
                      "zip_sha256": pins["archive_sha256"], "entry_sha256": pins["entry_sha256"],
                      "fresh_tree_sha256": pins["fresh_tree_sha256"], "fresh_files": len(verified),
                      "deployment_only_excluded": 3}))


if __name__ == "__main__":
    main()
