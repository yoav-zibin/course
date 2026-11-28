# Game server errors and replay evidence

Production game failures are reported in the protected Cloud Logging
`game_platform` log. The game-server bug queue and its dedicated daily job
are retired. Historical queue records remain available to data maintenance
and account deletion. The existing error-log review job can use the same
`game_function_timeout`, `game_function_memory`, `game_function_error` and
`computer_illegal_move` events as before. An ordinary rejected human move
is not a game failure.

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
