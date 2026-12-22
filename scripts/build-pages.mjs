// Assembles the Cloudflare Pages upload after `next build`: the static files Next would serve
// (public/ and .next/static) plus the worker that sends every other request to Cloud Run.
import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "dist-pages");

await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, "_next"), { recursive: true });
await cp(path.join(root, "public"), out, { recursive: true });
await cp(path.join(root, ".next/static"), path.join(out, "_next/static"), { recursive: true });
for (const file of ["_worker.js", "_routes.json", "_headers"]) {
  await cp(path.join(root, "cloudflare", file), path.join(out, file));
}
console.log(`Pages output in ${path.relative(root, out)}`);
