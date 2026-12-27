#!/usr/bin/bash
set -euo pipefail
[[ $# == 0 && $EUID == 0 && $PWD == /run/buildplay-ci-fixed-drain ]]
printf 'fixed-hosted-drain\n' |
  /usr/bin/timeout --kill-after=2s 3s /usr/bin/python3 -IB /run/buildplay-ci-fixed-drain/worker.py |
  /usr/bin/cat
