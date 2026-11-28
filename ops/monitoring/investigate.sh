#!/usr/bin/env bash
# Canned log queries for the game platform. Each prints JSON that you (or an agent) can read
# or pipe into tools/log_digest.py. Needs gcloud, signed in to the project.
#
#   ./investigate.sh alerts               # every minor and major alert, newest first
#   ./investigate.sh errors               # errors and crashes, with their request arguments
#   ./investigate.sh slow                 # slow and stuck requests, with their arguments
#   ./investigate.sh game                 # game functions that timed out, ran out of memory or failed
#   ./investigate.sh illegal              # rejected moves
#   ./investigate.sh signups              # surges and floods of new accounts
#   ./investigate.sh cause                # alerts with a likely_cause, a blocked event loop, slow database calls
#   ./investigate.sh browser              # errors the browsers reported (client_error)
#   ./investigate.sh request 3f9c2a1b7d4e8a60   # everything one request did
#   ./investigate.sh match MATCH_ID       # everything about one match
#   ./investigate.sh replay REPLAY_ID     # private chunks for an exact game replay
#   ./investigate.sh digest               # the summary of the last hours
# Options through the environment: PROJECT_ID, FRESHNESS (default 6h), LIMIT (default 500).
set -euo pipefail
FRESHNESS="${FRESHNESS:-6h}"
LIMIT="${LIMIT:-500}"
BASE='log_id("game_platform")'
read_logs() { gcloud ${PROJECT_ID:+--project="$PROJECT_ID"} logging read "$1" --freshness="$FRESHNESS" --limit="$LIMIT" --format=json; }

case "${1:-}" in
  alerts)  read_logs "$BASE AND jsonPayload.alert=(\"minor\" OR \"major\")" ;;
  errors)  read_logs "$BASE AND severity>=ERROR" ;;
  slow)    read_logs "$BASE AND jsonPayload.event=(\"request_slow\" OR \"request_very_slow\" OR \"request_stuck\")" ;;
  game)    read_logs "$BASE AND jsonPayload.event=(\"game_function_timeout\" OR \"game_function_memory\" OR \"game_function_error\" OR \"computer_illegal_move\" OR \"game_function_slow\")" ;;
  illegal) read_logs "$BASE AND jsonPayload.event=\"illegal_move\"" ;;
  signups) read_logs "$BASE AND jsonPayload.event=(\"signup_surge\" OR \"signup_flood\")" ;;
  cause)   read_logs "$BASE AND (jsonPayload.likely_cause:* OR jsonPayload.event=(\"event_loop_blocked\" OR \"store_slow\"))" ;;
  browser) read_logs "$BASE AND jsonPayload.event=(\"client_error\" OR \"client_error_spike\")" ;;
  request) read_logs "$BASE AND (jsonPayload.request_id=\"${2:?a request id}\" OR jsonPayload.request_id_stuck=\"$2\")" ;;
  match)   read_logs "$BASE AND jsonPayload.match_id=\"${2:?a match id}\"" ;;
  replay)
    replay_id=${2:?a replay id}
    [[ "$replay_id" =~ ^[0-9a-f]{32}$ ]] || { echo "Invalid replay id" >&2; exit 2; }
    # Unlike general investigations, this query needs every part.
    gcloud ${PROJECT_ID:+--project="$PROJECT_ID"} logging read \
      "$BASE AND jsonPayload.event=\"game_function_replay\" AND jsonPayload.replay_id=\"$replay_id\"" \
      --freshness="$FRESHNESS" --format=json
    ;;
  digest)  read_logs "$BASE" | python3 "$(dirname "${BASH_SOURCE[0]}")/../../tools/log_digest.py" - ;;
  *) sed -n '2,15p' "${BASH_SOURCE[0]}"; exit 1 ;;
esac
