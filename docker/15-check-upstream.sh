#!/bin/sh
set -eu
: "${API_UPSTREAM:?Set API_UPSTREAM to the internal API origin, without a path}"
case "$API_UPSTREAM" in
  *[!a-zA-Z0-9./:_-]*) echo "Invalid API_UPSTREAM" >&2; exit 1 ;;
esac
if ! printf '%s\n' "$API_UPSTREAM" | grep -Eq '^https?://[a-zA-Z0-9_][a-zA-Z0-9_.-]*(:[0-9]{1,5})?$'; then
  echo 'API_UPSTREAM must be http(s)://host[:port] without a trailing slash' >&2
  exit 1
fi
