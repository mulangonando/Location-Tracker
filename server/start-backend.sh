#!/bin/zsh
# Starts the SalesTrack backend for phone testing on a managed Mac.
# - FastAPI/uvicorn runs on 127.0.0.1:8001 (localhost only; Python is firewall-blocked for incoming)
# - A tiny Node proxy runs on 0.0.0.0:8000 and forwards to it (Node is firewall-allowed)
# Your phone connects to http://<this-mac-ip>:8000 exactly as before.
# Press Ctrl+C to stop both.

cd "/Users/I757135/Desktop/Personal/Projects/Location Tracker/server" || exit 1

echo "Starting API (uvicorn) on 127.0.0.1:8001 ..."
.venv/bin/uvicorn main:app --host 127.0.0.1 --port 8001 &
UVICORN_PID=$!

sleep 2

echo "Starting Node proxy on 0.0.0.0:8000 -> 127.0.0.1:8001 ..."
node "/Users/I757135/Desktop/Personal/Projects/Location Tracker/server/proxy.js" &
PROXY_PID=$!

cleanup() {
  echo ""
  echo "Stopping backend ..."
  kill "$UVICORN_PID" "$PROXY_PID" 2>/dev/null
  exit 0
}
trap cleanup INT TERM

echo ""
echo "Backend is up. Your phone can now reach the server."
echo "Leave this window open. Press Ctrl+C to stop."
wait
