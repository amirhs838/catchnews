#!/bin/bash
# SearXNG runner — auto-restart on crash
# نصب داخل پروژه تا پس از ری‌استارت محیط باقی بماند
BASE=/home/z/my-project/mini-services/searxng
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
