import fs from "fs";
import path from "path";

function walk(d, acc = []) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p, acc);
    else if (/\.js$/.test(f.name)) acc.push(p);
  }
  return acc;
}

const root = "src/navigation/routes";
for (const file of walk(root)) {
  let c = fs.readFileSync(file, "utf8");
  if (!/\blazy\s*\(/.test(c) || !/from\s+["']react["']/.test(c)) continue;

  const rel = path.relative(path.dirname(file), "src/navigation/lazyPage.js");
  const importPath = "./" + rel.replace(/\\/g, "/");

  const next = c.replace(
    /import\s*\{\s*lazy\s*\}\s*from\s*["']react["']\s*;?/,
    `import { lazyPage as lazy } from "${importPath}";`,
  );

  if (next !== c) {
    fs.writeFileSync(file, next);
    console.log("updated", file);
  }
}
