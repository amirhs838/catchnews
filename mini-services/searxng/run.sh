#!/bin/bash
# SearXNG runner — auto-restart on crash
PY=/home/z/searxng-venv/bin/python
export SEARXNG_SETTINGS_PATH=/home/z/my-project/mini-services/searxng/etc/settings.yml
export PYTHONPATH=/home/z/searxng-src
export SEARXNG_CONTACT_URL="mailto:admin@localhost"
export SEARXNG_BASE_URL="http://127.0.0.1:8888/"

while true; do
  cd /home/z/searxng-src
  "$PY" -m searx.webapp >> /home/z/my-project/mini-services/searxng/searxng.log 2>&1
  echo "[$(date)] searxng exited — restarting in 3s" >> /home/z/my-project/mini-services/searxng/searxng.log
  sleep 3
done
