#!/usr/bin/env node
// @decky/setup — install Decky (StreamDeck controller for Claude Code).
//
// Usage:
//   npx @decky/setup          # hooks-only install (use from anywhere)
//   node setup.js             # full install when run from repo root
//
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

// ── Node version check ──────────────────────────────────────────────────────
const [major] = process.versions.node.split(".").map(Number);
if (major < 20) {
  console.error(`ERROR: Node.js 20+ is required (found ${process.version}).`);
  process.exit(1);
}

const SCRIPT_DIR = __dirname;
const inRepo = fs.existsSync(path.join(SCRIPT_DIR, "bridge")) &&
               fs.existsSync(path.join(SCRIPT_DIR, "plugin"));

function run(cmd, cwd) {
  console.log(`  $ ${cmd}`);
  const result = spawnSync(cmd, { shell: true, stdio: "inherit", cwd: cwd ?? SCRIPT_DIR });
  if (result.error) {
    console.error(`ERROR: could not spawn command: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`ERROR: command failed with exit code ${result.status}`);
    process.exit(result.status ?? 1);
  }
}

console.log("=== Decky Setup ===");
console.log("");

// ── Full install (from repo clone) ──────────────────────────────────────────
if (inRepo) {
  console.log("[1/4] Installing bridge dependencies...");
  run("npm install --silent", path.join(SCRIPT_DIR, "bridge"));

  console.log("[2/4] Installing plugin dependencies and building...");
  run("npm install --silent", path.join(SCRIPT_DIR, "plugin"));
  run("npm run build --silent", path.join(SCRIPT_DIR, "plugin"));

  console.log("[3/4] Installing hooks...");
  require(path.join(SCRIPT_DIR, "hooks", "install.js"));

  console.log("[4/4] Linking Stream Deck plugin...");
  const PLUGIN_NAME = "com.decky.controller.sdPlugin";
  const pluginSrc = path.join(SCRIPT_DIR, "plugin", PLUGIN_NAME);

  // Resolve the platform-specific Stream Deck plugins directory.
  let pluginsDir;
  if (process.platform === "win32") {
    pluginsDir = path.join(process.env.APPDATA, "Elgato", "StreamDeck", "Plugins");
  } else if (process.platform === "darwin") {
    pluginsDir = path.join(require("node:os").homedir(), "Library", "Application Support", "com.elgato.StreamDeck", "Plugins");
  } else {
    // Linux — no official path; fall back to streamdeck CLI only.
    pluginsDir = null;
  }

  // Try the streamdeck CLI first; fall back to a direct symlink.
  const sdkCheck = spawnSync("streamdeck", ["--version"], { shell: true });
  if (sdkCheck.status === 0) {
    run("streamdeck link com.decky.controller.sdPlugin", path.join(SCRIPT_DIR, "plugin"));
    console.log("  Restart the Stream Deck app to see Decky actions.");
  } else if (pluginsDir) {
    const pluginDest = path.join(pluginsDir, PLUGIN_NAME);
    // Remove a previous symlink/junction so we can re-link cleanly.
    // On Windows, junctions appear as directories, so lstat().isSymbolicLink()
    // is false and unlinkSync() fails.  Use rmdirSync() for junctions.
    if (fs.existsSync(pluginDest)) {
      const stat = fs.lstatSync(pluginDest);
      if (stat.isSymbolicLink()) {
        fs.unlinkSync(pluginDest);
      } else if (process.platform === "win32" && stat.isDirectory()) {
        // Likely a junction from a previous install — rmdirSync removes the
        // junction itself without deleting the target contents.
        try {
          fs.rmdirSync(pluginDest);
        } catch {
          console.log(`  ${pluginDest} already exists and could not be removed. Skipping.`);
          console.log("  Remove it manually if you want to re-link.");
        }
      } else {
        console.log(`  ${pluginDest} already exists (not a symlink). Skipping.`);
        console.log("  Remove it manually if you want to re-link.");
      }
    }
    if (!fs.existsSync(pluginDest)) {
      fs.mkdirSync(pluginsDir, { recursive: true });
      fs.symlinkSync(pluginSrc, pluginDest, "junction");
      console.log(`  Linked ${PLUGIN_NAME} -> ${pluginDest}`);
      console.log("  Restart the Stream Deck app to see Decky actions.");
    }
  } else {
    console.log("  Could not determine Stream Deck plugins directory.");
    console.log("  Install @elgato/cli and re-run, or symlink manually:");
    console.log(`    ln -s "${pluginSrc}" <StreamDeck-Plugins-Dir>/${PLUGIN_NAME}`);
  }

  console.log("");
  console.log("=== Done ===");
  console.log("");
  console.log("Start the bridge:");
  if (process.platform === "win32") {
    console.log("  start.cmd");
    console.log("");
    console.log("Or directly:");
    console.log("  cd bridge && npm run dev");
  } else {
    console.log("  ./start.sh");
    console.log("");
    console.log("Or directly:");
    console.log("  cd bridge && npm run dev");
  }
} else {
  // ── Hooks-only install (npx from outside the repo) ──────────────────────
  console.log("Installing hooks only (bridge/plugin source not found).");
  console.log("");
  require(path.join(SCRIPT_DIR, "hooks", "install.js"));

  console.log("");
  console.log("To complete the full install, clone the repo and run setup.js:");
  console.log("  git clone https://github.com/billroy/decky.git");
  console.log("  cd decky && node setup.js");
}
