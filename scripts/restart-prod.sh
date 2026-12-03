#!/usr/bin/env bash
# Stop the local production server started for QA (identified by DATA_DIR=.data-e2e) and start a fresh one on :3100.
for p in $(pgrep -f "next-server|next start" || true); do
  if tr '\0' '\n' < /proc/$p/environ 2>/dev/null | grep -q '^DATA_DIR=.data-e2e$'; then kill "$p" 2>/dev/null; fi
done
sleep 1
DATA_DIR=.data-e2e NODE_ENV=production ADMIN_PASSWORD=e2e-admin-pass RATE_LIMIT_SCALE=50 nohup npx next start -p 3100 > /tmp/start3100.log 2>&1 &
for i in $(seq 1 40); do
  [ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3100/api/health)" = "200" ] && echo "prod :3100 up" && exit 0
  sleep 1
done
echo "prod :3100 failed to start" >&2; exit 1
