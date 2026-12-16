// The production image (Dockerfile) copies only server/ and shared/, so any server code that
// imports from src/ (or anywhere else) runs fine locally and in tests but crashes on Railway
// with ERR_MODULE_NOT_FOUND. Code the server and the browser both need belongs in shared/.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEPLOYED = ["server", "shared"];

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "node_modules" ? [] : sourceFiles(p);
    return /\.(js|mjs)$/.test(e.name) && !/\.test\.js$/.test(e.name) ? [p] : [];
  });
}

const IMPORT_RE = /(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

describe("deployed server code", () => {
  it("only imports files that the Docker image includes", () => {
    const outside = [];
    for (const dir of DEPLOYED) {
      for (const file of sourceFiles(path.join(ROOT, dir))) {
        for (const m of fs.readFileSync(file, "utf8").matchAll(IMPORT_RE)) {
          const spec = m[1] || m[2];
          if (!spec.startsWith(".")) continue; // packages and node: builtins
          const target = path.relative(ROOT, path.resolve(path.dirname(file), spec));
          if (!DEPLOYED.includes(target.split(path.sep)[0])) {
            outside.push(`${path.relative(ROOT, file)} -> ${spec}`);
          }
        }
      }
    }
    expect(outside).toEqual([]);
  });
});
