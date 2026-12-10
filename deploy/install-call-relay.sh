#!/usr/bin/env bash
# Run as root on the production VM. Arguments are its private and public IPv4 addresses.
set -euo pipefail
private_ip=${1:?private IPv4 address required}
public_ip=${2:?public IPv4 address required}
export DEBIAN_FRONTEND=noninteractive
apt-get install -y coturn
install -d -m 0755 /etc/buildplay
umask 077
if [[ ! -s /etc/buildplay/turn-secret ]]; then openssl rand -hex 32 > /etc/buildplay/turn-secret; fi
{
  cat <<EOF
realm=buildplay.fun
server-name=buildplay.fun
listening-ip=$private_ip
relay-ip=$private_ip
external-ip=$public_ip/$private_ip
listening-port=3478
min-port=49160
max-port=49359
use-auth-secret
fingerprint
stale-nonce=600
no-cli
no-tls
no-dtls
no-multicast-peers
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=100.64.0.0-100.127.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
user-quota=16
total-quota=200
EOF
  printf 'static-auth-secret='
  cat /etc/buildplay/turn-secret
} > /etc/turnserver.conf
chown root:turnserver /etc/turnserver.conf
chmod 0640 /etc/turnserver.conf
systemctl enable coturn
systemctl restart coturn
systemctl is-active coturn
