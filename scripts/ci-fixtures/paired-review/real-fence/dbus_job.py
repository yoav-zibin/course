"""Small sd-bus client for one fixed disposable systemd fixture."""

from contextlib import contextmanager
import ctypes as c
import json
import re


LIB = c.CDLL("libsystemd.so.0")
PTR = c.c_void_p
CHAR = c.c_char_p


class BusError(c.Structure):
    _fields_ = [("name", CHAR), ("message", CHAR), ("need_free", c.c_int)]


CALLBACK = c.CFUNCTYPE(c.c_int, PTR, PTR, PTR)
SYSTEM = ("org.freedesktop.systemd1", "/org/freedesktop/systemd1", "org.freedesktop.systemd1.Manager")
BUS = ("org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus")
JOB = re.compile(r"/org/freedesktop/systemd1/job/([1-9][0-9]*)")


def bind(name, result, *arguments):
    method = getattr(LIB, name)
    method.restype = result
    method.argtypes = arguments
    return method


open_system = bind("sd_bus_open_system", c.c_int, c.POINTER(PTR))
bus_unref = bind("sd_bus_unref", PTR, PTR)
message_unref = bind("sd_bus_message_unref", PTR, PTR)
slot_unref = bind("sd_bus_slot_unref", PTR, PTR)
new_call = bind("sd_bus_message_new_method_call", c.c_int, PTR, c.POINTER(PTR), CHAR, CHAR, CHAR, CHAR)
append_basic = bind("sd_bus_message_append_basic", c.c_int, PTR, c.c_char, PTR)
read_basic = bind("sd_bus_message_read_basic", c.c_int, PTR, c.c_char, PTR)
open_container = bind("sd_bus_message_open_container", c.c_int, PTR, c.c_char, CHAR)
close_container = bind("sd_bus_message_close_container", c.c_int, PTR)
call = bind("sd_bus_call", c.c_int, PTR, PTR, c.c_uint64, c.POINTER(BusError), c.POINTER(PTR))
free_error = bind("sd_bus_error_free", None, c.POINTER(BusError))
send = bind("sd_bus_send", c.c_int, PTR, PTR, c.POINTER(c.c_uint64))
flush = bind("sd_bus_flush", c.c_int, PTR)
process = bind("sd_bus_process", c.c_int, PTR, PTR)
add_match = bind("sd_bus_add_match", c.c_int, PTR, c.POINTER(PTR), CHAR, CALLBACK, PTR)
sender = bind("sd_bus_message_get_sender", CHAR, PTR)


def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)


def checked(result, operation):
    require(result >= 0, f"{operation} returned {result}")
    return result


def basic(message, kind, value):
    if kind in ("s", "o"):
        data = CHAR(value.encode())
    else:
        value_type = {"b": c.c_int, "t": c.c_uint64}[kind]
        data = c.byref(value_type(value))
    checked(append_basic(message, kind.encode(), data), "D-Bus append basic")


def get(message, kind):
    out = {"s": CHAR, "o": CHAR, "u": c.c_uint32}[kind]()
    require(read_basic(message, kind.encode(), c.byref(out)) > 0, "Incomplete D-Bus reply")
    return out.value.decode() if kind in ("s", "o") else out.value


@contextmanager
def container(message, kind, signature):
    checked(open_container(message, kind.encode(), signature.encode()), "D-Bus open container")
    yield
    checked(close_container(message), "D-Bus close container")


class Manager:
    def __init__(self, allowed_units):
        self.bus = PTR()
        self.match = PTR()
        self.allowed_units = frozenset(allowed_units)
        self.completed = []
        self.signal_failure = None
        checked(open_system(c.byref(self.bus)), "Open system bus")
        self.owner = self.owner_name()

        @CALLBACK
        def job_removed(message, _, _error):
            try:
                if sender(message) == self.owner.encode():
                    number, path, unit, result = (get(message, kind) for kind in "uoss")
                    if unit in self.allowed_units:
                        self.completed.append((number, path, unit, result))
                return 0
            except (RuntimeError, ValueError) as exc:
                self.signal_failure = exc
                return 0

        self.handler = job_removed
        rule = ("type='signal',interface='org.freedesktop.systemd1.Manager',member='JobRemoved',"
                f"sender='{self.owner}',path='/org/freedesktop/systemd1'")
        checked(add_match(self.bus, c.byref(self.match), rule.encode(), self.handler, None), "Subscribe to job signals")
        self.method(SYSTEM, "Subscribe", (), lambda _reply: None)

    def close(self):
        if self.match:
            slot_unref(self.match)
        if self.bus:
            bus_unref(self.bus)

    @contextmanager
    def message(self, bus, member):
        message = PTR()
        checked(new_call(self.bus, c.byref(message), *(field.encode() for field in (*bus, member))),
                "Build D-Bus method")
        try:
            yield message
        finally:
            message_unref(message)

    def reply(self, request, read, operation, *, owner=None):
        response = PTR()
        error = BusError()
        try:
            result = call(self.bus, request, 5_000_000, c.byref(error), c.byref(response))
            if result < 0:
                name = (error.name or b"<unset>")[:160].decode("utf-8", "replace")
                message = (error.message or b"<unset>")[:600].decode("utf-8", "replace")
                raise RuntimeError(f"D-Bus {operation} returned {result}: {json.dumps(name)} {json.dumps(message)}")
            if owner is not None:
                require(sender(response) == owner.encode(), "D-Bus manager sender changed")
            return read(response)
        finally:
            free_error(c.byref(error))
            message_unref(response)

    def method(self, bus, member, arguments, read):
        with self.message(bus, member) as message:
            for hint, value in arguments:
                basic(message, hint, value)
            return self.reply(message, read, member)

    def owner_name(self):
        owner = self.method(BUS, "GetNameOwner", (("s", SYSTEM[0]),), lambda reply: get(reply, "s"))
        require(re.fullmatch(r":[0-9]+\.[0-9]+", owner), "System manager has no unique sender name")
        return owner

    def pump(self):
        for _ in range(64):
            if checked(process(self.bus, None), "Read D-Bus signals") == 0:
                break
        require(self.signal_failure is None, "Malformed subscribed job signal")

    def start(self, unit, argv, *, gate=None, asynchronous=False, gate_worker=False):
        require(unit in self.allowed_units and (gate is None or gate in self.allowed_units), "Unknown synthetic unit")
        role = argv[-1]
        stem = unit.removesuffix(f"-{role}.service")
        root = f"/run/{stem}"
        require(role in {"operator","host","late","gate"} and re.fullmatch(r"pair-fence-ci-[0-9a-f]{16}", stem)
                and argv == ("/usr/bin/python3", "-IB", f"{root}/worker.py", f"{root}/{role}", role)
                and gate_worker == (role == "gate") and asynchronous == (role == "late")
                and gate == (f"{stem}-gate.service" if asynchronous else None), "Unexpected synthetic launch shape")
        props = {
            "Type": ("s", "oneshot" if gate_worker else "exec"), "PrivateNetwork": ("b", True),
            "ProtectHome": ("s", "yes"), "ProtectControlGroups": ("b", True),
            "NoNewPrivileges": ("b", True), "Restart": ("s", "no"), "KillMode": ("s", "control-group"),
            "ProtectSystem": ("s", "strict"), "ReadWritePaths": ("as", (root,)),
            "RuntimeMaxUSec": ("t", 40_000_000), "TimeoutStartUSec": ("t", 22_000_000),
            "TimeoutStopUSec": ("t", 4_000_000),
        }
        if not gate_worker:
            props["ExitType"] = ("s", "cgroup")
        else:
            props["RemainAfterExit"] = ("b", True)
        if gate is not None:
            props["After"] = ("as", (gate,))
            props["Requires"] = ("as", (gate,))
        with self.message(SYSTEM, "StartTransientUnit") as message:
            basic(message, "s", unit)
            basic(message, "s", "fail")
            with container(message, "a", "(sv)"):
                for name, (kind, value) in props.items():
                    with container(message, "r", "sv"):
                        basic(message, "s", name)
                        with container(message, "v", kind):
                            if kind == "as":
                                with container(message, "a", "s"):
                                    for item in value:
                                        basic(message, "s", item)
                            else:
                                basic(message, kind, value)
                with container(message, "r", "sv"):
                    basic(message, "s", "ExecStart")
                    with container(message, "v", "a(sasb)"):
                        with container(message, "a", "(sasb)"):
                            with container(message, "r", "sasb"):
                                basic(message, "s", argv[0])
                                with container(message, "a", "s"):
                                    for item in argv:
                                        basic(message, "s", item)
                                basic(message, "b", False)
            with container(message, "a", "(sa(sv))"):
                pass
            if asynchronous:
                cookie = c.c_uint64()
                checked(send(self.bus, message, c.byref(cookie)), "Send intentionally untracked start")
                checked(flush(self.bus), "Flush intentionally untracked start")
                return None
            path = self.reply(message, lambda reply: get(reply, "o"), "StartTransientUnit", owner=self.owner)
            match = JOB.fullmatch(path)
            require(match is not None, "System manager did not return a job object")
            return {"number": int(match[1]), "path": path, "unit": unit, "manager": self.owner}
