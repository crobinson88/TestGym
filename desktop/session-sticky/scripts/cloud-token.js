"use strict";

// Makes a SEPARATE workstream token for a shared (organization) cloud
// environment such as TGM. It is registered report-only, so the teammates whose
// sessions get it injected can add session rows but never read your list. Kept
// apart from the PC token so it can be revoked on its own.
//
//   node scripts/cloud-token.js [name]      (name defaults to "tgm")
//
// Writes ~/.claude/session-sticky-<name>-token.txt (the token, for the secure
// form) and prints only the hash, which is what you send Claude.

const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const name = (process.argv[2] || "tgm").replace(/[^a-z0-9-]/gi, "").toLowerCase() || "tgm";
const token = crypto.randomBytes(32).toString("base64url");
const hash = crypto.createHash("sha256").update(token, "utf8").digest("hex");
const file = path.join(os.homedir(), ".claude", `session-sticky-${name}-token.txt`);

fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(
  file,
  [
    `SESSION STICKY - ${name.toUpperCase()} CLOUD TOKEN (report-only)`,
    "Keep this private. Paste the token ONLY into the secure form Claude opens.",
    "",
    `Hash (send this to Claude):  ${hash}`,
    `Token (secure form only):    ${token}`,
    "",
  ].join(os.EOL),
  { mode: 0o600 },
);

try {
  const [cmd, args] =
    process.platform === "win32" ? ["notepad.exe", [file]] : process.platform === "darwin" ? ["open", ["-e", file]] : ["xdg-open", [file]];
  spawn(cmd, args, { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
} catch {
  // The path below is enough.
}

console.log(`✓ New ${name} token saved in ${file}`);
console.log("\nSend Claude this hash (safe to share):");
console.log(`  ${hash}`);
