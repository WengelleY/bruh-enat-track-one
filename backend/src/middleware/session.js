import { query } from "../db.js";
import { sha256 } from "../lib/crypto.js";

export async function requireSession(req, res, next) {
  try {
    const header = req.get("authorization") || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) return res.status(401).json({ error: "no_session" });
    const { rows } = await query(
      "UPDATE sessions SET last_seen = now() WHERE token_hash = $1 RETURNING id",
      [sha256(token)],
    );
    if (!rows.length) return res.status(401).json({ error: "no_session" });
    req.sessionId = rows[0].id;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalSessionId(req) {
  const header = req.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const { rows } = await query(
    "SELECT id FROM sessions WHERE token_hash = $1",
    [sha256(token)],
  );
  return rows[0]?.id || null;
}
