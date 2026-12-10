# Game server errors and replay evidence

Production game failures are reported in the protected Cloud Logging
`game_platform` log. The former game-server bug queue is retired. Its
historical records remain available to data maintenance and account deletion.
The daily Cloud Logging review checks `game_function_timeout`,
`game_function_memory`, `game_function_error`, `computer_illegal_move`,
`unexpected_exception`, and `http_5xx`. Ordinary rejected human moves are
logged at INFO.

The summary contains the game and version, match, function, request ID when
available, and error. A summary with a `replay_id` also identifies
`game_function_replay` entries in the same log. These entries are written
only to the configured structured log file and are linked by replay ID even
when the failure occurred outside a request. They carry compressed, numbered
parts so long inputs and game packages fit within log entry limits.

Read the parts with the same private Cloud Logging access used for server errors.
Run the decoder from a Python environment that can import `game_platform`.
Set `FRESHNESS` to cover the incident and use a new, private output path:

```bash
FRESHNESS=2d ops/monitoring/investigate.sh replay "$replay_id" |
  python -m game_platform.game_replay_log "$replay_id" ./replay-private.json
```

The decoder validates the count and checksum and creates the output file with
mode 600. It fails if parts are missing or conflict. A summary without replay
parts can still provide diagnostic context, but it cannot establish an exact
replay. Treat the decoded evidence as private and untrusted. It may include
hidden game state, game-specific random seeds and player context. Keep it out
of public logs, source control, issues and status reports. Protect the structured
log file and grant its Cloud Logging access only to trusted operators.

The replay includes the captured arguments and context, seed, frozen time,
source, schemas, unit-test contract, rule text, game version and observed
runtime metrics. When the runtime did not capture an invocation, report the
missing evidence. QuickJS's memory measurement is a snapshot, not exact peak
memory. Reproduce timeouts locally with the captured limits and count timeout
interrupts even when measured elapsed time is below the threshold. Never send
captured calls to production for replay.

Publish verified repairs to the same game through
[`PATCH /games/{game_id}`](agent-game-import.md#updating-a-game), sending only
changed fields and the update credential. Existing matches stay pinned to their
original game version. Report affected live matches to the owner.

## Daily repair

The user timer runs at **07:00 UTC**. From a durable checkout, install it as
the user with access to the Cloud project and the existing Codex thread.

```bash
python3 ops/monitoring/install_server_error_review.py \
  --project <cloud-project-id> --thread-id <existing-codex-thread-id>
systemctl --user list-timers buildplay-server-error-review.timer
journalctl --user -u buildplay-server-error-review.service
```

The scanner resumes from the last private batch checkpoint. A fresh
installation looks back seven days. The run queues Codex when new errors or
pending batches need investigation. For a timeout, the review runs the original
operation ten times sequentially before editing. Any attempt that exceeds the
threshold or times out triggers an optimization attempt and another ten-run
check of the candidate before publication.
