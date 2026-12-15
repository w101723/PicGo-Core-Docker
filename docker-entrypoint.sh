#!/bin/sh
set -eu
umask 077
if [ "${1:-}" = picgo ] && [ "${2:-}" = server ]; then
  node /usr/local/bin/picgo-configure.cjs
fi
exec "$@"
