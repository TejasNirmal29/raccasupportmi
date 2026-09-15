/**
 * Cross-platform test runner — avoids shell/glob differences between
 * Windows (local) and Linux (GitHub Actions).
 * Always exits non-zero when any test fails (Node TAP can report fail: N
 * with exit 0 on some Windows/Node combinations).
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
  // Keep worker usage deterministic on CI and Windows developer machines.
  ["--test-concurrency=1", "--import", "tsx", "--test", ...files],
  { cwd: backendRoot, env: process.env, shell: false },
);

let stdout = "";
let stderr = "";

child.stdout?.on("data", (chunk) => {
  const text = String(chunk);
  stdout += text;
  process.stdout.write(text);
});
child.stderr?.on("data", (chunk) => {
  const text = String(chunk);
  stderr += text;
  process.stderr.write(text);
});

child.on("close", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  const failMatch = /# fail (\d+)/.exec(stdout);
  const failedCount = failMatch ? Number(failMatch[1]) : 0;
  if (failedCount > 0) {
    process.exit(1);
  }
  if (code && code !== 0) {
    process.exit(code);
  }
  if (stderr.includes("ERR_TEST_FAILURE") || /not ok \d+/.test(stdout)) {
    // Belt-and-suspenders if TAP footer is missing
    const notOk = [...stdout.matchAll(/^not ok \d+/gm)];
    if (notOk.length > 0) process.exit(1);
  }
  process.exit(0);
});
