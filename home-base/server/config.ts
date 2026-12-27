import { randomInt } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export const DATA = path.resolve(process.env.BARK_DATA ?? path.join(project, "data"));
export const SOUND = path.join(DATA, "sound");
export const MOTION = path.join(DATA, "motion");
export const WEB = path.join(project, "dist/web");
export const TEST_RECEIVER = path.resolve(project, "../test-receiver/received");
export const PORT = Number(process.env.PORT) || 8080;

for (const folder of [SOUND, MOTION]) fs.mkdirSync(folder, { recursive: true });

/** The phone proves itself with the pairing code, and people with the PIN. Both are made on the first start. */
interface Secrets { pairingCode: string; pin: string }

function loadSecrets(): Secrets {
  const file = path.join(DATA, "secrets.json");
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
  const sixDigits = () => String(randomInt(100_000, 1_000_000));
  // Keep the test receiver's code if there is one, so nothing has to change on the phone
  const old = path.join(TEST_RECEIVER, "pairing-code.txt");
  const secrets = { pairingCode: fs.existsSync(old) ? fs.readFileSync(old, "utf8").trim() : sixDigits(), pin: sixDigits() };
  fs.writeFileSync(file, JSON.stringify(secrets, null, 2));
  return secrets;
}

export const secrets = loadSecrets();
