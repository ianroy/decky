#!/usr/bin/env bash
# Decky — full install: deps, build, hooks, Claude settings, StreamDeck link.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"

echo "=== Decky Installer ==="
echo ""

# 1. Install npm dependencies
echo "[1/4] Installing dependencies..."
(cd "$ROOT/bridge" && npm install --silent)
(cd "$ROOT/plugin" && npm install --silent)
echo "  done."

# 2. Build plugin
echo "[2/4] Building plugin..."
(cd "$ROOT/plugin" && npm run build --silent)
echo "  done."

# 3. Install hooks and register in Claude settings
echo "[3/4] Installing hooks..."
"$ROOT/hooks/install.sh"

# 4. Link StreamDeck plugin
echo "[4/4] Linking StreamDeck plugin..."
PLUGIN_NAME="com.decky.controller.sdPlugin"
PLUGIN_SRC="$ROOT/plugin/$PLUGIN_NAME"

if command -v streamdeck &>/dev/null; then
  (cd "$ROOT/plugin" && streamdeck link "$PLUGIN_NAME" 2>/dev/null || true)
  echo "  done. Restart the Stream Deck app to see Decky actions."
else
  # Fall back to a direct symlink into the platform-specific plugins dir.
  if [[ "$OSTYPE" == darwin* ]]; then
    PLUGINS_DIR="$HOME/Library/Application Support/com.elgato.StreamDeck/Plugins"
  else
    PLUGINS_DIR=""  # Linux has no standard path; require CLI.
  fi

  if [[ -n "$PLUGINS_DIR" ]]; then
    PLUGIN_DEST="$PLUGINS_DIR/$PLUGIN_NAME"
    mkdir -p "$PLUGINS_DIR"
    if [[ -L "$PLUGIN_DEST" ]]; then
      rm "$PLUGIN_DEST"
    fi
    if [[ ! -e "$PLUGIN_DEST" ]]; then
      ln -s "$PLUGIN_SRC" "$PLUGIN_DEST"
      echo "  Linked $PLUGIN_NAME -> $PLUGIN_DEST"
      echo "  Restart the Stream Deck app to see Decky actions."
    else
      echo "  $PLUGIN_DEST already exists (not a symlink). Skipping."
      echo "  Remove it manually if you want to re-link."
    fi
  else
    echo "  'streamdeck' CLI not found. Install it with: npm install -g @elgato/cli"
    echo "  Then run: cd plugin && streamdeck link $PLUGIN_NAME"
  fi
fi

echo ""
echo "=== Install complete ==="
echo ""
echo "Next: run ./start.sh to start the bridge, then add Decky Slot buttons to your deck."
