import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = resolve(root, "src/ha-disabled-card.js");
const distDir = resolve(root, "dist");
const distFile = resolve(distDir, "ha-disabled-card.js");
const rootFile = resolve(root, "ha-disabled-card.js");

mkdirSync(distDir, { recursive: true });

const contents = readFileSync(source, "utf8");
writeFileSync(distFile, contents);
copyFileSync(distFile, rootFile);

console.log("Wrote dist/ha-disabled-card.js and ha-disabled-card.js");
