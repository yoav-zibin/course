#!/usr/bin/env bash
# Source draft. Explicit disposable-hosted use only.
set -euo pipefail
umask 077
[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted ]]
[[ ${BLIND_MEMORY_HOSTED_OPT_IN:-} == aligned-hidden-v1 && $# == 4 ]]
src=$(realpath -e "$1")
catalog=$(realpath -e "$2")
scope=$3
venv=$(realpath -e "$4")
[[ -n ${RUNNER_TEMP:-} && $PWD == "$RUNNER_TEMP/"* ]]
[[ $src == "$RUNNER_TEMP/"* && $catalog == "$RUNNER_TEMP/"* ]]
[[ $venv == "$RUNNER_TEMP/"* && -x $venv/bin/python ]]
[[ -f static/app/entry.json ]]
case "$scope" in
    stationary|progression) seconds=2580 ;;
    *) exit 2 ;;
esac
[[ ${GITHUB_RUN_ID:-} =~ ^[0-9]+$ && ${GITHUB_RUN_ATTEMPT:-} =~ ^[0-9]+$ ]]
read -r unit_nonce < /proc/sys/kernel/random/uuid
unit_nonce=${unit_nonce//-/}
[[ $unit_nonce =~ ^[a-f0-9]{32}$ ]]
unit="blind-memory-$scope-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT-$unit_nonce"
target="$RUNNER_TEMP/blind-memory-$scope"
mkdir "$target" "$target/evidence"
mkfifo "$target/request.fifo" "$target/response.fifo"
node_bin=$(command -v node)
[[ $node_bin == /* ]]
python3 "$src/control.py" "$PWD/audit"

cat > "$target/held.sh" <<'HELD'
set -euo pipefail
umask 077
scratch=$1
node_bin=$2
for ((i=0; i<100; i++)); do
    [[ ! -f $scratch/sample-authorized ]] || break
    sleep 0.2
done
[[ -f $scratch/sample-authorized ]]
status=0
(
    # Request first, then response. Actor opens the reciprocal ends in this order.
    exec 0<"$scratch/request.fifo" 1>"$scratch/response.fifo" || exit 125
    for ((i=0; i<100; i++)); do
        [[ ! -f $scratch/actor-settings-ready ]] || break
        sleep 0.2 || exit 125
    done
    [[ -f $scratch/actor-settings-ready ]] || exit 125
    read -r actor_pid < "$scratch/actor-settings-ready" || exit 125
    [[ $actor_pid =~ ^[1-9][0-9]*$ ]] || exit 125
    read -r actual_actor_group < "/proc/$actor_pid/cgroup" || exit 125
    [[ $actual_actor_group == 0::/* && $actual_actor_group != */blind-memory-* ]] || exit 125
    exec "$node_bin" audit/blind-play-host.mjs "$scratch/evidence/pass_and_play.json" "$scratch/evidence/pass_and_play"
) || status=$?
printf '%s\n' "$status" > "$scratch/driver-exit.tmp"
mv "$scratch/driver-exit.tmp" "$scratch/driver-exit"
# Keep the cgroup available for terminal counters after the browser host exits.
for ((i=0; i<100; i++)); do
    if [[ -f $scratch/sample-complete ]]; then exit "$status"; fi
    sleep 0.2
done
exit 124
HELD

started=false
actor=
finish() {
    result=$?
    trap - EXIT
    local drain=true
    if "$started"; then
        python3 "$src/ownership.py" unit-stop "$unit" "$target" || drain=false
    fi
    if [[ -n $actor ]]; then
        if python3 "$src/ownership.py" actor-stop "$unit" "$target" "$actor" "$$"; then
            wait "$actor" || true
        else
            drain=false
        fi
    fi
    if "$drain"; then
        rm -f "$target/request.fifo" "$target/response.fifo"
    else
        result=1
    fi
    exit "$result"
}
trap finish EXIT
sudo systemd-run --quiet --unit="$unit" --uid="$(id -u)" --working-directory="$PWD" \
    --property=MemoryAccounting=yes --property=MemoryMax=1536M --property=MemorySwapMax=0 \
    --property=PrivateNetwork=yes --property=OOMPolicy=continue --property=KillMode=control-group \
    --property="RuntimeMaxSec=$seconds" --property=TimeoutStopSec=2s \
    --setenv="E2E_PYTHON=$venv/bin/python" \
    --setenv="PLAYWRIGHT_BROWSERS_PATH=$RUNNER_TEMP/diagnostic-chromium" \
    /usr/bin/bash "$target/held.sh" "$target" "$node_bin"
started=true
python3 "$src/ownership.py" unit-start "$unit" "$target"
# No proxy or capture conversion on the path. FIFO streams are bounded by the
# kernel. The only observer here is a synthetic actor kept outside the unit.
BLIND_MEMORY_ARM=$scope timeout --kill-after=2 "$seconds" \
    /usr/bin/bash -c 'exec "$1" audit/blind-memory-control.mjs "$2" "$3/evidence" >"$3/request.fifo" <"$3/response.fifo"' \
    actor "$node_bin" "$catalog" "$target" >"$target/actor.stdout" 2>"$target/actor.stderr" &
actor=$!
python3 "$src/ownership.py" actor-start "$unit" "$target" "$actor" "$$"
python3 "$src/sample.py" "$unit" "$target" "$actor" "$scope"
actor_status=0
wait "$actor" || actor_status=$?
actor=
printf '%s\n' "$actor_status" > "$target/actor-wait.txt"
[[ $actor_status == 0 ]]
for ((i=0; i<30; i++)); do
    systemctl show "$unit.service" --property=ActiveState,Result,ExecMainCode,ExecMainStatus > "$target/completion.txt"
    if grep -Eq '^ActiveState=(inactive|failed)$' "$target/completion.txt"; then break; fi
    sleep 0.2
done
grep -qx 'ActiveState=inactive' "$target/completion.txt"
grep -qx 'Result=success' "$target/completion.txt"
grep -qx '0' "$target/driver-exit"
