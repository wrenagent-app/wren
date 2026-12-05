#!/usr/bin/env bash
# Rebuilds app.html and index.html from the patch modules. Every step is idempotent:
# running it twice gives byte-identical output.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 theme/apply_theme.py      # cream and gold theme, temple background
python3 brand/apply_logo.py       # Wren mark, favicon, wordmark
python3 brand/apply_chains.py     # chain logos and badges
python3 live/apply_live.py        # live data layer, launchpads, honeypot screen, token pages
python3 parity/apply_parity.py    # Home, Markets, Developers, All chains, backend client
python3 scripts/build_docs.py     # docs Guide and Tools pages from docs-src/
python3 brand/apply_meta.py      # link previews (Open Graph, X cards)
python3 embed_app.py              # embeds app.html and docs.html into index.html
