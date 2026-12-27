// Copies clips saved by the test receiver into the home base. Clips that are already here are skipped.
import fs from "node:fs";
import path from "node:path";
import { saveAlert, saveClip } from "./clips.js";
import { TEST_RECEIVER } from "./config.js";

const folder = path.resolve(process.argv[2] ?? TEST_RECEIVER);
if (!fs.existsSync(folder)) {
  console.error(`There is no folder at ${folder}`);
  process.exit(1);
}

const alerts = path.join(folder, "alerts.jsonl");
if (fs.existsSync(alerts)) fs.readFileSync(alerts, "utf8").split("\n").filter(Boolean).forEach((line) => saveAlert(JSON.parse(line)));

let added = 0, skipped = 0, failed = 0;
for (const name of fs.readdirSync(folder).filter((n) => n.endsWith(".json"))) {
  const file = path.join(folder, name);
  try {
    if (saveClip(JSON.parse(fs.readFileSync(file, "utf8")), fs.readFileSync(file.replace(/\.json$/, ".wav")))) added++;
    else skipped++;
  } catch (error) {
    failed++;
    console.error(`${name}: ${(error as Error).message}`);
  }
}
console.log(`${added} clips added, ${skipped} already here, ${failed} could not be read`);
