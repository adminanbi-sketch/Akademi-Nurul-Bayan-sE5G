#!/usr/bin/env bash
# Menjalankan SiAkad ANBI (butuh Node.js 18+). Data: folder ./storage
cd "$(dirname "$0")"
command -v node >/dev/null 2>&1 || { echo "Node.js belum terpasang. Unduh di https://nodejs.org (versi 18 ke atas)."; exit 1; }
exec node server.js
