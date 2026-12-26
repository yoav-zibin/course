"""Compile paired synthetic browser sandbox data. No subprocess or dispatch."""

import ast
from dataclasses import dataclass
import fcntl
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import stat


class Refused(RuntimeError):
    pass


SOURCE_SHA256 = "7b5dab562066d66b2a8060f517964b7578dfa0e48abe1c39cc4cab8642f80ee9"
ORDINARY_SLICE = "paired-fixture-audits.slice"
PAIRED_SLICE = "paired-fixture-paired.slice"
TARGETS = ("/fixture-sandbox/repo", "/fixture-sandbox/repo/static/app", "/fixture-sandbox/python",
           "/fixture-sandbox/node", "/fixture-sandbox/browsers", "/fixture-sandbox/input")
PAIR_OVERRIDES = {"RuntimeMaxSec": "1200", "Restart": "no", "ExitType": "cgroup",
                  "KillMode": "control-group"}


def need(condition, problem):
    if not condition:
        raise Refused(problem)


@dataclass(frozen=True)
class Policy:
    properties: tuple[tuple[str, str], ...]
    environment: tuple[tuple[str, str], ...]
    executable: tuple[str, ...]


def stock_policy(source: bytes) -> Policy:
    """Extract data from an exact stock source pin without importing or running it."""
    need(sha256(source).hexdigest() == SOURCE_SHA256, "Stock sandbox source digest differs")
    tree = ast.parse(source)
    main, = (node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == "main")
    command, = (node.value for node in ast.walk(main) if isinstance(node, ast.Assign)
                and any(isinstance(target, ast.Name) and target.id == "command" for target in node.targets))
    mounts, = (node.value for node in ast.walk(main) if isinstance(node, ast.Assign)
               and any(isinstance(target, ast.Name) and target.id == "mounts" for target in node.targets))
    need(tuple(ast.literal_eval(node.elts[1]) for node in mounts.elts) == TARGETS,
         "Stock ordered mount destinations differ")
    literal = [node.value for node in command.elts if isinstance(node, ast.Constant) and isinstance(node.value, str)]
    fields = tuple(tuple(option.removeprefix("--property=").split("=", 1))
                   for option in literal if option.startswith("--property="))
    env = tuple(tuple(option.removeprefix("--setenv=").split("=", 1))
                for option in literal if option.startswith("--setenv="))
    executable = tuple(literal[-4:])
    need(dict(fields)["RuntimeMaxSec"] == "10800" and f"--slice={ORDINARY_SLICE}" in literal,
         "Ordinary stock slice or time ceiling differs")
    need(executable == ("/fixture-runtime/node", f"{TARGETS[0]}/fixture-host.js",
                        f"{TARGETS[-1]}/setup.json", "/fixture-sandbox/output/receipt"),
         "Unexpected stock executable or arguments")
    return Policy(fields, env, executable)


@dataclass(frozen=True)
class Inputs:
    """Read-only paths already bound to a private stock packet and runtime seal."""
    mode: str
    host: Path
    renderer: Path
    setup_bytes: bytes
    catalog_bytes: bytes
    evidence: Path


@dataclass(frozen=True)
class Runtime:
    python: Path
    node_modules: Path
    browsers: Path
    owner: int


@dataclass(frozen=True)
class Worker:
    slot: int
    name: str
    expected_cgroup: str
    slice: str
    working_directory: str
    policy: Policy
    uid: int
    writable: tuple[Path, str]
    readonly: tuple[tuple[Path, str], ...]
    setup_bytes: bytes
    catalog_bytes: bytes
    pipe_role: str


@dataclass(frozen=True)
class PipeEnds:
    role: str
    host_stdin: int
    host_stdout: int


def verify_pipe_ends(workers: tuple[Worker, Worker], ends: tuple[PipeEnds, PipeEnds]):
    """Verify the trusted operator's existing pipe directions and isolation."""
    need(len(workers) == len(ends) == 2, "Expected exactly two paired pipe bindings")
    observed = set()
    for worker, pipe in zip(workers, ends, strict=True):
        need(pipe.role == worker.pipe_role, "A paired pipe belongs to another lane")
        for fd, direction in ((pipe.host_stdin, os.O_RDONLY), (pipe.host_stdout, os.O_WRONLY)):
            need(type(fd) is int and fd >= 3, "Worker pipe cannot reuse inherited standard IO")
            info = os.fstat(fd)
            identity = (info.st_dev, info.st_ino)
            need(stat.S_ISFIFO(info.st_mode) and fcntl.fcntl(fd, fcntl.F_GETFL) & os.O_ACCMODE == direction
                 and identity not in observed, "Worker pipe has a wrong type, direction or shared inode")
            observed.add(identity)


def safe_path(path: Path, *, exists):
    need(path.is_absolute() and not re.search(r"[\s:%$\\]", str(path))
         and path.resolve(strict=exists) == path, "Mount path is not a canonical local absolute path")
    if exists:
        need(path.is_dir(), "Expected mounted directory is missing")
    else:
        need(not path.exists() and not path.is_symlink() and
             (path.parent.is_dir() or not path.parent.exists() and path.parent.parent.is_dir()),
             "Evidence path is not fresh")


def compile_pair(token: str, lanes: tuple[Inputs, Inputs], runtime: Runtime, source: bytes) -> tuple[Worker, Worker]:
    need(re.fullmatch(r"[0-9a-f]{24}", token) and len(lanes) == 2
         and tuple(lane.mode for lane in lanes) == ("computer", "pass_and_play"),
         "Expected two ordered ordinary stock lanes")
    need(type(runtime.owner) is int and 0 < runtime.owner < 2**32-1, "Reviewer uid is not an ordinary account")
    stock = stock_policy(source)
    overrides = dict(stock.properties) | PAIR_OVERRIDES
    policy = Policy(tuple(overrides.items()), stock.environment, stock.executable)
    if any(a.evidence.is_relative_to(b.evidence) for a, b in (lanes, lanes[::-1])):
        raise Refused("Lane output roots overlap")
    mounted = tuple(path for lane in lanes for path in (lane.host, lane.renderer)) + (
        runtime.python, runtime.node_modules, runtime.browsers
    )
    results = []
    for slot, lane in enumerate(lanes, 1):
        for path in (lane.host, lane.renderer, runtime.python, runtime.node_modules, runtime.browsers):
            safe_path(path, exists=True)
        safe_path(lane.evidence, exists=False)
        need(not any(lane.evidence.is_relative_to(path) or path.is_relative_to(lane.evidence) for path in mounted),
             "Writable worker output overlaps a read-only stock mount")
        setup = json.loads(lane.setup_bytes)
        need(isinstance(setup, dict) and set(setup) <= {"catalog","mode","players","width","height","mobile","allowed_seats"}
             and setup.get("catalog") == "../catalog.json" and setup.get("mode") == lane.mode
             and type(setup.get("players")) is int and setup["players"] == 2
             and setup.get("width") == 390 and setup.get("height") == 844
             and setup.get("mobile") is True and setup.get("allowed_seats") == [1]
             and type(setup["allowed_seats"][0]) is int,
             "Mode or stock setup changed")
        catalog = json.loads(lane.catalog_bytes)
        need(isinstance(catalog, list) and len(catalog) == 1 and isinstance(catalog[0], dict),
             "Isolated stock catalog does not contain one pinned game")
        setup = {**setup, "catalog": "catalog.json"}
        work = lane.evidence / "paired-browser"
        identity = f"paired-fixture-browser-{token}-{slot}.service"
        inputs = (lane.host, lane.renderer, runtime.python, runtime.node_modules, runtime.browsers, work / "input")
        results.append(Worker(slot, identity, f"/paired-fixture.slice/{PAIRED_SLICE}/{identity}",
                              PAIRED_SLICE, TARGETS[0], policy, runtime.owner,
                              (work / "output", "/fixture-sandbox/output"), tuple(zip(inputs, TARGETS, strict=True)),
                              json.dumps(setup).encode(), lane.catalog_bytes, f"{token}-{slot}"))
    return results[0], results[1]
