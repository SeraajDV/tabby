import { cp, mkdir, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const target = join(process.cwd(), "public", "ocr");
await mkdir(join(target, "core"), { recursive: true });
await mkdir(join(target, "lang"), { recursive: true });
const worker = join(dirname(require.resolve("tesseract.js/package.json")), "dist", "worker.min.js");
const core = dirname(require.resolve("tesseract.js-core/package.json"));
const english = dirname(require.resolve("@tesseract.js-data/eng/package.json"));
await cp(worker, join(target, "worker.min.js"));
for (const file of await readdir(core)) {
  if (/^tesseract-core.*\.(wasm|js)$/.test(file)) await cp(join(core, file), join(target, "core", file));
}
let languageCopied = false;
for (const dir of ["4.0.0", "4.0.0_best_int"]) {
  try {
    const files = await readdir(join(english, dir));
    if (files.includes("eng.traineddata.gz")) {
      await cp(join(english, dir, "eng.traineddata.gz"), join(target, "lang", "eng.traineddata.gz"));
      languageCopied = true;
      break;
    }
    if (!languageCopied) throw new Error("English OCR trained data was not found in the installed package.");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
