#!/usr/bin/env bash
cd "$(dirname "$0")"
command -v node >/dev/null 2>&1 || { echo "Node.js belum terpasang (https://nodejs.org, versi 18+)."; exit 1; }
exec node server.js --dev
