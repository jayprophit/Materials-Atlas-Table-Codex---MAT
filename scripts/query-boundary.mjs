// Generic read-only query boundaries. No scientific record content is changed.
import fs from "node:fs";
import path from "node:path";

const DENIED = new Set(["__proto__", "constructor", "prototype"]);
export function getOwnDotted(object, dotted) {
  if (typeof dotted !== "string" || dotted.length === 0 || dotted.length > 512) return undefined;
  const parts = dotted.split(".");
  if (parts.length > 32 || parts.some(part => !part || DENIED.has(part))) return undefined;
  let node = object;
  for (const part of parts) {
    if (node === null || typeof node !== "object" || !Object.hasOwn(node, part)) return undefined;
    node = node[part];
  }
  return node;
}

// Resolve within the selected root and refuse symlinked path components. The
// root is a trusted local checkout, not a hostile concurrent filesystem sandbox.
export function regularWithin(root, target, kind = "file") {
  const base = path.resolve(root);
  const candidate = path.resolve(target);
  const rel = path.relative(base, candidate);
  if (rel === ".." || rel.startsWith(".." + path.sep) || path.isAbsolute(rel)) return false;
  try {
    if (!fs.lstatSync(base).isDirectory()) return false;
    const parts = rel ? rel.split(path.sep) : [];
    let cursor = base;
    for (let i = 0; i < parts.length; i++) {
      cursor = path.join(cursor, parts[i]);
      const st = fs.lstatSync(cursor);
      if (st.isSymbolicLink()) return false;
      if (i < parts.length - 1 && !st.isDirectory()) return false;
      if (i === parts.length - 1) return kind === "dir" ? st.isDirectory() : st.isFile();
    }
    return kind === "dir";
  } catch { return false; }
}
