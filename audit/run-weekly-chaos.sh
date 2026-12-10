#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

checkout=$1
state=$2
prompt=$3
test -d "$checkout/.git" || git -C "$checkout" rev-parse --git-dir >/dev/null
test -r "$prompt"
mkdir -p "$state"
exec 9>"$state/run.lock"
if ! flock -n 9; then
    echo 'A weekly BuildPlay chaos audit is already running.'
    exit 0
fi
if [[ "${4:-}" == --check ]]; then
    /usr/bin/codex login status >/dev/null 2>&1
    /usr/bin/gh api repos/yoav-zibin/course --jq .full_name
    git -C "$checkout" ls-remote origin refs/heads/main >/dev/null
    echo 'Weekly Codex audit credentials, checkout and prompt are ready.'
    exit 0
fi

run_dir="$state/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir "$run_dir"
ln -sfnT "$run_dir" "$state/latest"
if /usr/bin/codex exec --ephemeral --json --color never \
    --sandbox danger-full-access --config 'approval_policy="never"' \
    --cd "$checkout" --output-last-message "$run_dir/result.md" - \
    < "$prompt" > "$run_dir/worker.log" 2>&1; then
    result=0
else
    result=$?
fi
if [[ -s "$run_dir/result.md" ]]; then
    cp "$run_dir/result.md" "$state/latest.md"
else
    printf 'Weekly Codex audit exited with status %s. Inspect %s.\n' "$result" "$run_dir/worker.log.gz" > "$state/latest.md"
fi
gzip "$run_dir/worker.log"
printf 'Weekly BuildPlay audit finished with status %s; summary: %s/latest.md\n' "$result" "$state"
exit "$result"
