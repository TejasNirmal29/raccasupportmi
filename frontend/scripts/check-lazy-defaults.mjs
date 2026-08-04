import fs from "fs";
import path from "path";

const routesDir = "src/navigation/routes";
const aliases = {
  "@views": "src/views",
  "@layouts": "src/layouts",
  "@components": "src/components",
  "@hooks": "src/hooks",
};

function walk(d, acc = []) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p, acc);
    else if (/\.(js|jsx)$/.test(f.name)) acc.push(p);
  }
  return acc;
}

const re = /lazy\(\(\)\s*=>\s*import\(["']([^"']+)["']\)/g;
const missing = [];

for (const file of walk(routesDir)) {
  const txt = fs.readFileSync(file, "utf8");
  let m;
  while ((m = re.exec(txt))) {
    let imp = m[1];
    for (const [a, t] of Object.entries(aliases)) {
      if (imp.startsWith(a + "/")) {
        imp = imp.replace(a, t);
        break;
      }
    }
    const candidates = [
      imp + ".jsx",
      imp + ".js",
      path.join(imp, "index.jsx"),
      path.join(imp, "index.js"),
    ];
    const found = candidates.find((c) => fs.existsSync(c));
    if (!found) {
      missing.push({ file, imp, reason: "file missing" });
      continue;
    }
    const src = fs.readFileSync(found, "utf8");
    if (!/export\s+default\b/.test(src)) {
      missing.push({ file, imp: found, reason: "no default export" });
    }
  }
}

console.log(JSON.stringify(missing, null, 2));
console.log("count", missing.length);
