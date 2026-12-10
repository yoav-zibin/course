#!/usr/bin/env bash
# Both distributions install the quickjs module. Remove the old distribution
# before switching, and keep its wheel available in case installation fails.
set -euo pipefail

python=$1
destination=$2
case "$destination" in
    quickjs-ng*) previous=quickjs ;;
    quickjs[\<\>\=]*) previous=quickjs-ng ;;
    *) exit 0 ;;
esac

previous_version=$("$python" -m pip show "$previous" 2>/dev/null | sed -n 's/^Version: //p') || exit 0
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
"$python" -m pip download --quiet --only-binary=:all: --no-deps --dest "$work" \
    "$destination" "$previous==$previous_version"
"$python" -m pip uninstall -y "$previous"
if ! "$python" -m pip install --quiet --force-reinstall --no-index --no-deps \
    --find-links "$work" "$destination"; then
    "$python" -m pip install --quiet --force-reinstall --no-index --no-deps \
        --find-links "$work" "$previous==$previous_version"
    exit 1
fi
