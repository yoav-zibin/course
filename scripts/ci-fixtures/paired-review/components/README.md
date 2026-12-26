# Synthetic paired review components

The hosted job runs these Python standard-library fixtures independently
from its existing lifecycle tests and disposable PID 1 FD-store proof.

- Lease tests use temporary Linux file descriptors to check both exclusive
  locks, partial acknowledgement, inode substitution and anchor continuity.
- Launch-fence tests use synthetic manager receipts to check deterministic
  one-use outputs and require positive job completion, bound operator and
  worker identities, and fresh cgroup drain. Ambiguous launches remain held.
- Sandbox tests parse a pinned dummy source without importing it. They verify
  two data-only worker descriptions, a fixed policy and distinct local FIFO
  ends. They never execute the dummy command.

The export contains no privileged installer, configured D-Bus collector,
real broker or stock packet binding. It does not exercise managed unit
integration, live launch, immutable server mount reopening, or reviewer
execution. The separate existing PID 1 test remains the operating-system
proof for descriptor retention on a disposable hosted runner.
