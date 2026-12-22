#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")/.."
mkdir -p .local/settings .local/secrets .local/records
if [ ! -e .local/settings/devices.json ]; then
    cp deploy/settings/devices.json .local/settings/devices.json
fi
if [ ! -e .local/records/.recording-start ]; then
    date +%s > .local/records/.recording-start
fi
if [ ! -e .local/records/体重记录.csv ]; then
    printf '称重时间,体重（kg）\n' > .local/records/体重记录.csv
fi
if [ ! -e .env ]; then
    printf 'NOOKLINE_UID=%s\nNOOKLINE_GID=%s\n' "$(id -u)" "$(id -g)" > .env
fi
printf '%s\n' 'Local configuration ready. Edit .local/settings/devices.json and .env.'
