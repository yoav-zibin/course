# Paired review lifecycle validation

Run these commands from the repository root in an explicitly allocated
GitHub-hosted Linux job. The export adds a standalone fixture directory.
It needs no application services, credentials, browser, game endpoints,
or deployment configuration.

Run the generic lifecycle proof with the standard library.

```bash
python3 -B -m unittest discover -s scripts/ci-fixtures/paired-review -p 'test_paired_review.py' -v
```

Run the operating-system proof in a separate disposable
`ubuntu-24.04` job with a three-minute job timeout, a root-capable runner,
PID 1 systemd 255 or later, and unified cgroups.

```bash
sudo --preserve-env=GITHUB_ACTIONS,RUNNER_ENVIRONMENT \
  timeout --signal=TERM --kill-after=10s 125s \
  python3 -IB scripts/ci-fixtures/paired-review/fdstore_fixture.py
```

The second command checks exact manager acknowledgement before admitting a
synthetic host. It rejects a one-descriptor acknowledgement, kills the lease
worker while the fully admitted host remains alive, and tests both original
lock inodes with fresh independent exclusive contenders. It also checks that
the manager holds both descriptors after the host main process exits, that
cleanup refuses a still-populated cgroup, and that both locks become available
only after kernel drain and explicit descriptor-store cleanup. An independent
synthetic unit retains the lease unit reference through the test. The command
prints a JSON transition trace on success.

The fixture creates randomized synthetic units and root-owned temporary
files on the disposable runner. Cleanup targets only this invocation's exact
synthetic units. If drain cannot be verified, the command fails and the
disposable runner supplies the final cleanup boundary. A passing hosted result
would verify lifecycle behavior in this fixture. Integrating the lease with a
real managed runner requires separate validation.

The systemd fixture follows the [service descriptor storage settings] and
[notification protocol].

[service descriptor storage settings]: https://www.freedesktop.org/software/systemd/man/255/systemd.service.html#FileDescriptorStoreMax=
[notification protocol]: https://www.freedesktop.org/software/systemd/man/255/sd_notify.html
