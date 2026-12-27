import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { secrets } from "./config.js";
import { db } from "./db.js";

const COOKIE = "bark_session";
const NINETY_DAYS = 90 * 24 * 3600 * 1000;
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));

/** Ten wrong tries from one device, then it must wait 5 minutes. */
const wrong = new Map<string, { count: number; until: number }>();
const blocked = (ip: string) => {
  const entry = wrong.get(ip);
  if (entry && entry.until < Date.now()) wrong.delete(ip);
  return (wrong.get(ip)?.count ?? 0) >= 10;
};
const countWrong = (ip: string) => wrong.set(ip, { count: (wrong.get(ip)?.count ?? 0) + 1, until: Date.now() + 300_000 });

/** For the phone app. */
export function needPairingCode(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip ?? "";
  if (blocked(ip)) return void res.status(429).json({ error: "Too many wrong codes. Wait 5 minutes." });
  if (same(req.get("X-Pairing-Code") ?? "", secrets.pairingCode)) return next();
  countWrong(ip);
  res.status(401).json({ error: "The pairing code is wrong" });
}

const tokenOf = (req: Request) => /(?:^|;\s*)bark_session=([0-9a-f]{64})/.exec(req.headers.cookie ?? "")?.[1];

/** For the web page. The person's name is kept in res.locals. */
export function needSignIn(req: Request, res: Response, next: NextFunction) {
  const token = tokenOf(req);
  const session = token && db.prepare("SELECT name FROM sessions WHERE token_hash = ? AND created_at > ?").get(hash(token), Date.now() - NINETY_DAYS);
  if (!session) return void res.status(401).json({ error: "Enter the PIN first" });
  res.locals.name = (session as { name: string }).name;
  next();
}

export function signIn(req: Request, res: Response) {
  const ip = req.ip ?? "";
  if (blocked(ip)) return void res.status(429).json({ error: "Too many wrong PINs. Wait 5 minutes and try again." });
  const name = String(req.body?.name ?? "").trim().slice(0, 40);
  if (!name) return void res.status(400).json({ error: "Enter your name, so labels show who made them." });
  if (!same(String(req.body?.pin ?? "").trim(), secrets.pin)) {
    countWrong(ip);
    return void res.status(401).json({ error: "That PIN is wrong. It is shown where the home base was started." });
  }
  wrong.delete(ip);
  const token = randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").run(hash(token), name, Date.now());
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: "strict", maxAge: NINETY_DAYS });
  res.json({ name });
}

export function signOut(req: Request, res: Response) {
  const token = tokenOf(req);
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hash(token));
  res.clearCookie(COOKIE).json({ ok: true });
}
