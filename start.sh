#!/bin/sh
cd "$(dirname "$0")"
echo "Drivo running at http://localhost:8080  (Ctrl+C to stop)"
(sleep 1; (open http://localhost:8080 || xdg-open http://localhost:8080) >/dev/null 2>&1) &
python3 -m http.server 8080
