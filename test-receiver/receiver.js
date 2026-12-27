// A small receiver for testing the Bark Collar app. It needs only Node.js: node receiver.js
// It is not the final base station. It saves each clip as two files in the "received" folder.
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.argv[2]) || 8080;
const FOLDER = path.join(__dirname, "received");
const CODE_FILE = path.join(FOLDER, "pairing-code.txt");
const LARGEST = 20 * 1024 * 1024;

fs.mkdirSync(FOLDER, { recursive: true });
if (!fs.existsSync(CODE_FILE)) fs.writeFileSync(CODE_FILE, String(crypto.randomInt(100000, 1000000)));
const pairingCode = fs.readFileSync(CODE_FILE, "utf8").trim();

class BadRequest extends Error {}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let size = 0;
    req.on("data", (part) => {
      size += part.length;
      if (size > LARGEST) { reject(new BadRequest("too large")); req.destroy(); }
      else parts.push(part);
    });
    req.on("end", () => resolve(Buffer.concat(parts)));
    req.on("aborted", () => reject(new BadRequest("the phone disconnected")));
    req.on("error", reject);
  });
}

function parseJson(text) {
  try { return JSON.parse(text); } catch { throw new BadRequest("not valid JSON"); }
}

// Splits a multipart form into { details, sound }
function readForm(req, body) {
  const boundary = /boundary=([^;]+)/.exec(req.headers["content-type"] || "")?.[1];
  if (!boundary) throw new BadRequest("not a multipart form");
  const line = Buffer.from(`--${boundary}`);
  const form = {};
  for (let at = body.indexOf(line); at >= 0;) {
    const next = body.indexOf(line, at + line.length);
    if (next < 0) break;
    const part = body.subarray(at + line.length + 2, next - 2);   // without the line breaks around it
    const gap = part.indexOf("\r\n\r\n");
    const name = /name="([^"]+)"/.exec(part.subarray(0, gap).toString())?.[1];
    if (name) form[name] = part.subarray(gap + 4);
    at = next;
  }
  return form;
}

function saveClip(form) {
  if (!form.details || !form.sound) throw new BadRequest("details or sound is missing");
  const clip = parseJson(form.details.toString());
  const sound = form.sound;
  if (!/^[0-9a-f-]{36}$/.test(clip.clip_id) || !/^[\dT:.-]+Z$/.test(clip.started_at)) throw new BadRequest("bad clip_id or started_at");
  const expected = 44 + Math.round((clip.duration_ms * 16000) / 1000) * 2;
  if (sound.toString("latin1", 0, 4) !== "RIFF" || Math.abs(sound.length - expected) > 64) throw new BadRequest("the sound is incomplete");

  const name = path.join(FOLDER, `${clip.started_at.slice(0, 19).replace(/:/g, "-")}_${clip.clip_id}`);
  if (fs.existsSync(`${name}.json`)) return { clip, duplicate: true };
  // The same moment on this laptop's clock, for lining up with sound recorded here
  clip.started_at_laptop = new Date(Date.parse(clip.started_at) + (clip.clock_offset_ms || 0)).toISOString();
  fs.writeFileSync(`${name}.wav`, sound);
  fs.writeFileSync(`${name}.json.part`, JSON.stringify(clip));
  fs.renameSync(`${name}.json.part`, `${name}.json`);           // last, so a .json means the clip is complete
  return { clip, duplicate: false };
}

async function answer(req) {
  if (req.headers["x-pairing-code"] !== pairingCode) return [401, { error: "wrong pairing code" }];
  if (req.method === "GET" && req.url === "/time") return [200, { now_ms: Date.now() }];

  if (req.method === "POST" && req.url === "/alerts") {
    const alert = parseJson((await readBody(req)).toString());
    fs.appendFileSync(path.join(FOLDER, "alerts.jsonl"), JSON.stringify({ ...alert, received_at: new Date().toISOString() }) + "\n");
    console.log(`Bark alert   ${alert.barked_at}  score ${alert.score}`);
    return [200, { ok: true }];
  }

  if (req.method === "POST" && req.url === "/clips") {
    const { clip, duplicate } = saveClip(readForm(req, await readBody(req)));
    const gps = clip.gps.at(-1);
    console.log(`Clip ${duplicate ? "again  " : "saved  "} ${clip.started_at}  ${clip.duration_ms / 1000} s, ${clip.barks.length} bark(s), ` +
      `${clip.gyro.t_ms.length} gyroscope and ${clip.accel.t_ms.length} accelerometer readings, ` +
      `${clip.barks[0]?.motion}, ${clip.place}, ${gps ? `GPS within ${gps.accuracy_m} m` : "no GPS"}`);
    return [200, { saved: true, duplicate }];
  }
  return [404, { error: "not found" }];
}

http.createServer(async (req, res) => {
  let code, body;
  try {
    [code, body] = await answer(req);
  } catch (error) {
    [code, body] = error instanceof BadRequest ? [400, { error: error.message }] : [500, { error: "could not save" }];
    console.log(`Refused ${req.method} ${req.url}: ${error.message}`);
  }
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}).listen(PORT, () => {
  console.log("Receiver is running. In the app, enter:\n");
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list) if (a.family === "IPv4" && !a.internal) console.log(`  Laptop address: ${a.address}:${PORT}   (${name})`);
  }
  console.log(`  Pairing code:   ${pairingCode}\n\nClips are saved in ${FOLDER}\n`);
});
