import { cp, mkdir, rm, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "web");
const output = path.join(root, "dist");

for (const required of ["index.html", "app.js", "styles.css", "wasm/maze.js", "wasm/maze.wasm"]) {
  const info = await stat(path.join(source, required));
  if (!info.isFile()) throw new Error(`Missing required web asset: ${required}`);
}

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(source, output, { recursive: true });
console.log("RouteMaze static build created in dist/");
