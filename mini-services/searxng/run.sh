#!/bin/bash
# SearXNG runner — auto-restart on crash
# مسیر پروژه به‌صورت خودکار از محل اسکریپت تشخیص داده می‌شود (قابل استفاده روی هر سرور)
SELF=$(readlink -f "$0")
BASE=$(dirname "$SELF")
PY="$BASE/.venv/bin/python"
export SEARXNG_SETTINGS_PATH="$BASE/etc/settings.yml"
export PYTHONPATH="$BASE/searxng-src"
export SEARXNG_CONTACT_URL="mailto:admin@localhost"
export SEARXNG_BASE_URL="http://127.0.0.1:8888/"
export PATH="$BASE/.venv/bin:$PATH"

while true; do
  cd "$BASE/searxng-src"
  "$PY" -m searx.webapp >> "$BASE/searxng.log" 2>&1
  echo "[$(date)] searxng exited — restarting in 3s" >> "$BASE/searxng.log"
  sleep 3
done
