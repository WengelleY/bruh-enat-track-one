import { Router } from "express";
import { query } from "../db.js";
import {
  randomToken,
  sha256,
  encryptText,
  decryptText,
} from "../lib/crypto.js";
import { requireSession } from "../middleware/session.js";

const router = Router();

// POST /api/session -> { token }  (called once, when she first opens the safe space)
router.post("/", async (req, res, next) => {
  try {
    const token = randomToken();
    await query("INSERT INTO sessions (token_hash) VALUES ($1)", [
      sha256(token),
    ]);
    res.status(201).json({ token });
  } catch (err) {
    next(err);
  }
});

// GET /api/session/profile -> { displayName }
router.get("/profile", requireSession, async (req, res, next) => {
  try {
    const { rows } = await query(
      "SELECT display_name_enc FROM sessions WHERE id = $1",
      [req.sessionId],
    );
    res.json({ displayName: decryptText(rows[0]?.display_name_enc) });
  } catch (err) {
    next(err);
  }
});

// PUT /api/session/profile { displayName }  -- her name as her trusted people know her
router.put("/profile", requireSession, async (req, res, next) => {
  try {
    const name = String(req.body.displayName || "")
      .trim()
      .slice(0, 30);
    await query("UPDATE sessions SET display_name_enc = $1 WHERE id = $2", [
      encryptText(name),
      req.sessionId,
    ]);
    res.json({ displayName: name || null });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/session -> wipes her session, trusted people and alert log
router.delete("/", requireSession, async (req, res, next) => {
  try {
    await query("DELETE FROM sessions WHERE id = $1", [req.sessionId]);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
