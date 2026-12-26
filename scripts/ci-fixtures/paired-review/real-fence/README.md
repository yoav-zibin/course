# Real disposable PID 1 launch-fence fixture

This is a separate, unrun hosted probe. It uses Linux cgroup v2, systemd 255
or later, and the runner's existing `libsystemd` through Python ctypes.
It creates only inert units with names derived from a private synthetic
run token, and uses no browser, product data, external endpoints, or package
installation. The existing real FD-store fixture stays separate.

On a separately allocated disposable GitHub-hosted Ubuntu 24.04 runner,
run from this directory with a three-minute job timeout.

~~~sh
sudo --preserve-env=GITHUB_ACTIONS,RUNNER_ENVIRONMENT \
  timeout --signal=TERM --kill-after=5s 115s \
  python3 -IB fixture.py
~~~

The positive case subscribes and binds the unique PID 1 bus sender before
asking `StartTransientUnit` for a fixed synthetic operator and host. It
persists the job object, ID and exact unit before proceeding, matches the
subscribed completion signal, and verifies the initially populated cgroups
against the manager invocation and actual kernel member PIDs. The host main
exits while a tracked child is still in its cgroup, so closure is refused
until the child and operator both drain. Keep an open descriptor to the
captured cgroup throughout. The positive verdict requires either
`populated=0` on the same inode or its actual kernel unlink with the captured
descriptor reporting deletion, after proven unit closure and no same-unit
outstanding job. Absence of a textual path alone cannot close a slot.

The late case places the worker behind a live synthetic oneshot dependency,
submits its attempt without keeping the method reply, and observes a real
queued job while the worker PID is still missing. After the dependency gate
opens, the exact worker really starts and drains. The attempt stays held
because its accepted job receipt was never persisted, and the original
output claim refuses a second use without sending a new request. Teardown
explicitly stops only this fixture's generated unit names and fails closed
if their bound control groups cannot be shown drained. Successful JSON
output contains the synthetic job receipts, completions, initial identities
and hold/closure transitions for the hosted artifact.

This proof uses a controlled instance and one system manager on a disposable
runner. It leaves the real cross-manager operator, broker restart, system
manager re-exec/identity continuity, private mount and pipe handoff, and
managed installation to separate verification. The first hosted attempt
must still establish that the dynamic service properties and cgroup unlink
observations behave as expected on the exact runner image.

[systemd manager D-Bus interface](https://www.freedesktop.org/software/systemd/man/255/org.freedesktop.systemd1.html)
