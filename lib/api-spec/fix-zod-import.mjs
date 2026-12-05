// Orval (v8.23+) emits Zod v4 syntax (e.g. `zod.int()`), but this workspace
// pins zod 3.25, which ships the v4 API under the `zod/v4` subpath.
// Runs as orval's afterAllFilesWrite hook for the zod output.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "api-zod",
  "src",
  "generated",
);

for (const entry of fs.readdirSync(dir, { recursive: true })) {
  const file = path.join(dir, String(entry));
  if (!file.endsWith(".ts")) continue;
  const src = fs.readFileSync(file, "utf8");
  const out = src.replace(/from ['"]zod['"]/g, "from 'zod/v4'");
  if (out !== src) fs.writeFileSync(file, out);
}
