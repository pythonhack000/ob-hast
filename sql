#!/bin/sh
# Runs SQL (a file path or a literal string) against the water-hack project via the Management API.
cd "$(dirname "$0")"
if [ -f "$1" ]; then q=$(cat "$1"); else q=$1; fi
jq -n --arg q "$q" '{query:$q}' | curl -sS -w "\n%{http_code}\n" \
  -H "Authorization: Bearer $(cat .sb-token)" -H "Content-Type: application/json" \
  --data @- "https://api.supabase.com/v1/projects/$(cat .sb-ref)/database/query"
