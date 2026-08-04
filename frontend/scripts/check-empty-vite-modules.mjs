import fs from "fs";
import path from "path";
import http from "http";

function walk(d, acc = []) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p, acc);
    else if (/\.(js|jsx)$/.test(f.name)) acc.push(p);
  }
  return acc;
}

const re = /lazy\(\(\)\s*=>\s*import\(["']([^"']+)["']\)/g;
const targets = new Set();

for (const file of walk("src/navigation/routes")) {
  const txt = fs.readFileSync(file, "utf8");
  let m;
  while ((m = re.exec(txt))) {
    let imp = m[1];
    if (imp.startsWith("@views/")) imp = imp.replace("@views", "src/views");
    const cands = [
      `${imp}.jsx`,
      `${imp}.js`,
      path.join(imp, "index.jsx"),
      path.join(imp, "index.js"),
    ];
    const found = cands.find((c) => fs.existsSync(c));
    if (found) targets.add(found.replace(/\\/g, "/"));
  }
}

function get(url) {
  return new Promise((resolve, reject) => {
    http
      .get(url, (res) => {
        let d = "";
        res.on("data", (c) => (d += c));
        res.on("end", () => resolve({ status: res.statusCode, body: d }));
      })
      .on("error", reject);
  });
}

const empty = [];
for (const t of [...targets].sort()) {
  const url = `http://localhost:5173/${t}`;
  const { status, body } = await get(url);
  const meaningful = body
    .replace(/\/\/# sourceMappingURL=.*/s, "")
    .trim().length;
  if (status !== 200 || meaningful < 50) {
    empty.push({ t, status, len: body.length, meaningful });
  }
}

console.log(JSON.stringify(empty, null, 2));
console.log(`checked ${targets.size}, empty ${empty.length}`);
process.exit(empty.length ? 1 : 0);
