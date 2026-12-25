/* `npm version` runs this: it gives manifest.json and versions.json the number that package.json just got. */
import { readFileSync, writeFileSync } from "node:fs";

const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const write = (file, data) => writeFileSync(file, `${JSON.stringify(data, null, "\t")}\n`);

const { version } = read("package.json");
const manifest = { ...read("manifest.json"), version };
write("manifest.json", manifest);
write("versions.json", { ...read("versions.json"), [version]: manifest.minAppVersion });
