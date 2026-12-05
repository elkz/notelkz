#!/usr/bin/env bash
# Twitch break switch for notelkz.net. The page picks it up within a minute; no restart needed.
#   sudo /var/www/notelkz/deploy/break.sh                         on a break, no return date
#   sudo /var/www/notelkz/deploy/break.sh 2026-12-28              back on that date (shows a countdown)
#   sudo /var/www/notelkz/deploy/break.sh 2026-12-28 "Christmas"  ...with a message on the page
#   sudo /var/www/notelkz/deploy/break.sh off                     back to normal (follows Twitch)
set -euo pipefail
f=/var/www/notelkz/web/data/status.json
if [ "${1:-}" = off ]; then rm -f "$f"; echo "Break off: the site follows Twitch again."; exit 0; fi
until="${1:-}"; msg="${2:-}"
if [ -n "$until" ] && ! { [[ $until =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] && date -d "$until" >/dev/null 2>&1; }; then
  echo "The date must look like 2026-12-28." >&2; exit 1
fi
python3 -c 'import json,sys; print(json.dumps({"mode": "holiday", "holiday": {"until": sys.argv[1], "message": sys.argv[2]}}))' "$until" "$msg" > "$f"
chmod 644 "$f"
echo "On a break${until:+ until $until}. Undo with: sudo $0 off"
