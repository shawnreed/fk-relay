#!/bin/bash
# Serves the FK Relay Giraffe app at http://localhost:5177/ until this window is closed.
cd "$(dirname "$0")/docs" || exit 1
PORT=5177
echo "FK Relay running at http://localhost:$PORT/  (close this window to stop)"
if command -v python3 >/dev/null 2>&1; then
  exec python3 -m http.server "$PORT" --bind 127.0.0.1
elif command -v npx >/dev/null 2>&1; then
  exec npx --yes http-server -p "$PORT" -a 127.0.0.1 -c-1
else
  echo "Needs python3 or Node. Install either, then run this again."; read -r
fi
