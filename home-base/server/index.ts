import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import os from "node:os";
import { needPairingCode, needSignIn, signIn, signOut } from "./auth.js";
import { addCause, BadRequest, causes, clearOldPositions, clipsToLabel, findClips, labelHistory, saveAlert, saveClip, saveLabel, soundFile, status, undoLabels } from "./clips.js";
import { DATA, PORT, secrets, WEB } from "./config.js";
import { db } from "./db.js";
import { report, sendZip } from "./report.js";

const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.set({
    "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  next();
});
app.use(express.json({ limit: "200kb" }));

// ---- The phone app: the same three calls as the test receiver ----

const form = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5_000_000, fieldSize: 5_000_000, files: 1, fields: 5 } });

app.get("/time", needPairingCode, (_req, res) => void res.json({ now_ms: Date.now() }));

app.post("/alerts", needPairingCode, (req, res) => {
  saveAlert(req.body);
  console.log(`Bark heard    ${new Date().toLocaleTimeString()}  score ${req.body.score}`);
  res.json({ ok: true });
});

app.post("/clips", needPairingCode, form.single("sound"), (req, res) => {
  if (!req.file || typeof req.body?.details !== "string") throw new BadRequest("the details or the sound are missing");
  let details: any;
  try { details = JSON.parse(req.body.details); } catch { throw new BadRequest("the details are not valid JSON"); }
  const isNew = saveClip(details, req.file.buffer);
  console.log(`Clip ${isNew ? "saved   " : "repeated"} ${new Date().toLocaleTimeString()}  ${details.duration_ms / 1000} s, ${details.barks.length} bark(s)`);
  res.json({ saved: true, duplicate: !isNew });         // the phone deletes its copy only after this
});

// ---- The web page ----

const api = express.Router();
api.post("/sign-in", signIn);
api.post("/sign-out", signOut);
api.use(needSignIn);
api.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

api.get("/me", (_req, res) => void res.json({ name: res.locals.name }));
api.get("/status", (_req, res) => void res.json(status()));
api.get("/causes", (_req, res) => void res.json(causes()));
api.post("/causes", (req, res) => void res.json(addCause(req.body, res.locals.name)));
api.get("/to-label", (_req, res) => void res.json(clipsToLabel()));
api.get("/clips", (req, res) => {
  const day = (value: unknown, end: boolean) => {
    const time = value ? new Date(`${value}T${end ? "23:59:59.999" : "00:00:00"}`).getTime() : end ? Number.MAX_SAFE_INTEGER : 0;
    if (Number.isNaN(time)) throw new BadRequest("the date is wrong");
    return time;
  };
  const { cause = "", emotion = "", from, to, offset } = req.query;
  res.json(findClips(String(cause), String(emotion), day(from, false), day(to, true), Math.max(0, Number(offset) || 0)));
});
api.get("/clips/:id/sound", (req, res, next) => {
  if (!db.prepare("SELECT 1 FROM clips WHERE id = ?").get(req.params.id)) return void res.status(404).json({ error: "That clip is not here" });
  res.sendFile(soundFile(req.params.id), { headers: { "Cache-Control": "private, max-age=86400" }, cacheControl: false }, (error) => error && next(error));
});
api.get("/clips/:id/history", (req, res) => void res.json(labelHistory(req.params.id)));
api.post("/labels", (req, res) => void res.json({ ids: saveLabel(req.body, res.locals.name) }));
api.post("/labels/undo", (req, res) => { undoLabels(req.body?.ids, res.locals.name); res.json({ ok: true }); });
api.get("/report", (_req, res) => void res.json(report()));
api.get("/download", (_req, res) => sendZip(res));
api.use((_req, res) => void res.status(404).json({ error: "Not found" }));
app.use("/api", api);

app.use(express.static(WEB));

app.use((error: any, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(error);
  const asked = error instanceof BadRequest || error instanceof multer.MulterError || error.type?.startsWith("entity.");
  if (!asked) console.error(`${req.method} ${req.path} failed:`, error);
  res.status(asked ? 400 : 500).json({ error: asked ? error.message : "Something went wrong on the home base" });
});

clearOldPositions();

const server = app.listen(PORT, (error) => {
  if (error) {
    console.error((error as NodeJS.ErrnoException).code === "EADDRINUSE"
      ? `Port ${PORT} is already in use. Stop the test receiver, or whatever else is using it, and try again.` : error.message);
    process.exit(1);
  }
  const addresses = Object.entries(os.networkInterfaces()).flatMap(([name, list]) =>
    (list ?? []).filter((a) => a.family === "IPv4" && !a.internal).map((a) => `${a.address}:${PORT}   (${name})`));
  console.log(`The home base is running.

Labelling page
  On this laptop:  http://localhost:${PORT}
${addresses.map((a) => `  On home Wi-Fi:   http://${a}`).join("\n")}
  PIN:             ${secrets.pin}

Bark Collar app
${addresses.map((a) => `  Laptop address:  ${a}`).join("\n")}
  Pairing code:    ${secrets.pairingCode}

Everything is saved in ${DATA}
`);
});

process.on("SIGINT", () => { server.close(); db.close(); process.exit(0); });
