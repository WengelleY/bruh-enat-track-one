import { Router } from 'express';
import { query } from '../db.js';
import { encryptText, decryptText } from '../lib/crypto.js';
import { normalisePhone, CONTACT_MESSAGES } from '../lib/safety.js';
import { requireSession } from '../middleware/session.js';
import { badRequest } from '../middleware/security.js';

const router = Router();
router.use(requireSession);
const MAX_CONTACTS = 6;

// The phone only ever gets "Person 1" and the last 2 digits. Names and numbers stay on the
// server (encrypted), so someone holding her phone can't read them, even with developer tools.
function toJson(r, position) {
  const phone = decryptText(r.phone_enc) || '';
  return { id: r.id, position, phoneEnd: phone.slice(-2), message: r.message };
}
async function positionOf(sessionId, id) {
  const { rows } = await query('SELECT id FROM circle_contacts WHERE session_id = $1 ORDER BY created_at', [sessionId]);
  return rows.findIndex((x) => x.id === id) + 1;
}

function readMessage(value, fallback) {
  if (value === undefined) return fallback;
  if (!CONTACT_MESSAGES.includes(value)) throw badRequest('invalid_message');
  return value;
}

// GET /api/circle -> [{ id, position, phoneEnd, message }]
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await query(
      'SELECT id, label_enc, phone_enc, message FROM circle_contacts WHERE session_id = $1 ORDER BY created_at',
      [req.sessionId],
    );
    res.json(rows.map((r, i) => toJson(r, i + 1)));
  } catch (err) { next(err); }
});

// POST /api/circle { label, phone, message? }   message: call_me | come_get_me | call_police
router.post('/', async (req, res, next) => {
  try {
    const label = String(req.body.label || '').trim().slice(0, 40);
    const phone = normalisePhone(req.body.phone);
    const message = readMessage(req.body.message, 'call_me');
    if (!label) throw badRequest('label_required');
    if (!phone) throw badRequest('invalid_phone');
    const { rows: count } = await query('SELECT count(*)::int AS n FROM circle_contacts WHERE session_id = $1', [req.sessionId]);
    if (count[0].n >= MAX_CONTACTS) throw badRequest('circle_full');
    const { rows } = await query(
      `INSERT INTO circle_contacts (session_id, label_enc, phone_enc, message)
       VALUES ($1, $2, $3, $4) RETURNING id, label_enc, phone_enc, message`,
      [req.sessionId, encryptText(label), encryptText(phone), message],
    );
    res.status(201).json(toJson(rows[0], count[0].n + 1));
  } catch (err) { next(err); }
});

// PATCH /api/circle/:id { label?, phone?, message? }
router.patch('/:id', async (req, res, next) => {
  try {
    const { rows: found } = await query(
      'SELECT id, label_enc, phone_enc, message FROM circle_contacts WHERE id = $1 AND session_id = $2',
      [req.params.id, req.sessionId],
    );
    if (!found.length) return res.status(404).json({ error: 'not_found' });
    const label = req.body.label === undefined ? decryptText(found[0].label_enc) : String(req.body.label).trim().slice(0, 40);
    const phone = req.body.phone === undefined ? decryptText(found[0].phone_enc) : normalisePhone(req.body.phone);
    const message = readMessage(req.body.message, found[0].message);
    if (!label) throw badRequest('label_required');
    if (!phone) throw badRequest('invalid_phone');

    const { rows } = await query(
      `UPDATE circle_contacts SET label_enc = $1, phone_enc = $2, message = $3
       WHERE id = $4 AND session_id = $5 RETURNING id, label_enc, phone_enc, message`,
      [encryptText(label), encryptText(phone), message, req.params.id, req.sessionId],
    );
    res.json(toJson(rows[0], await positionOf(req.sessionId, rows[0].id)));
  } catch (err) { next(err); }
});

// DELETE /api/circle/:id
router.delete('/:id', async (req, res, next) => {
  try {
    await query('DELETE FROM circle_contacts WHERE id = $1 AND session_id = $2', [req.params.id, req.sessionId]);
    res.status(204).end();
  } catch (err) { next(err); }
});

export default router;
