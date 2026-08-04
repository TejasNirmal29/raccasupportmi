/**
 * Cross-platform test runner — avoids shell/glob differences between
 * Windows (local) and Linux (GitHub Actions).
 */
import { readdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backendRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const testsDir = path.join(backendRoot, "tests");

const files = (await readdir(testsDir))
  .filter((name) => name.endsWith(".test.mts"))
  .sort()
  .map((name) => path.join(testsDir, name));

if (files.length === 0) {
  console.error("No *.test.mts files found in tests/");
  process.exit(1);
}

const child = spawn(
  process.execPath,
  ["--import", "tsx", "--test", ...files],
  { stdio: "inherit", cwd: backendRoot, env: process.env },
);

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
