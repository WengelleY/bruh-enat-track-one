import { Router } from 'express';
import { query } from '../db.js';
import { encryptText, decryptText, decryptBuffer, randomToken, sha256 } from '../lib/crypto.js';
import { normaliseCaseCode } from '../lib/caseCode.js';
import { verifyPassword, DUMMY_HASH } from '../lib/passwords.js';
import { requireStaff, canSee } from '../middleware/staff.js';
import { badRequest } from '../middleware/security.js';

const router = Router();
const STATUSES = ['received', 'in_review', 'referred', 'closed'];
const SESSION_HOURS = 8;

function audit(staffId, reportId, action) {
  return query('INSERT INTO staff_audit (staff_id, report_id, action) VALUES ($1, $2, $3)', [staffId, reportId, action]);
}

// POST /api/staff/login { email, password } -> { token, staff }
router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const { rows } = await query(
      `SELECT s.id, s.email, s.role, s.password_hash, sv.name AS service_name
       FROM staff s LEFT JOIN services sv ON sv.id = s.service_id WHERE s.email = $1`,
      [email],
    );
    const ok = await verifyPassword(password, rows[0]?.password_hash || DUMMY_HASH);
    if (!rows.length || !ok) return res.status(401).json({ error: 'invalid_login' });

    const token = randomToken();
    await query(
      `INSERT INTO staff_sessions (token_hash, staff_id, expires_at) VALUES ($1, $2, now() + interval '${SESSION_HOURS} hours')`,
      [sha256(token), rows[0].id],
    );
    const s = rows[0];
    res.json({ token, staff: { email: s.email, role: s.role, serviceName: s.service_name } });
  } catch (err) { next(err); }
});

router.use(requireStaff);

// POST /api/staff/logout
router.post('/logout', async (req, res, next) => {
  try {
    await query('DELETE FROM staff_sessions WHERE token_hash = $1', [req.staffTokenHash]);
    res.status(204).end();
  } catch (err) { next(err); }
});

// GET /api/staff/me
router.get('/me', (req, res) => {
  const s = req.staff;
  res.json({ email: s.email, role: s.role, serviceName: s.service_name });
});

// GET /api/staff/reports?status=received&code=218664 -> newest first, emergencies on top
//   code: she says her code on the phone or at the desk -> find her report
router.get('/reports', async (req, res, next) => {
  try {
    const status = STATUSES.includes(req.query.status) ? req.query.status : null;
    let codeHash = null;
    if (req.query.code) {
      const code = normaliseCaseCode(req.query.code);
      if (!code) throw badRequest('invalid_case_code');
      codeHash = sha256(code);
    }
    const isAdmin = req.staff.role === 'admin';
    const { rows } = await query(
      `SELECT r.id, r.case_code_enc, r.help_type, r.violence_type, r.is_emergency, r.region, r.status,
              r.safe_to_call, r.created_at, r.updated_at, sv.name AS service_name,
              (SELECT count(*)::int FROM evidence e WHERE e.report_id = r.id) AS evidence_count,
              (SELECT count(*)::int FROM report_replies rr WHERE rr.report_id = r.id AND rr.read_at IS NULL) AS replies_waiting
       FROM reports r LEFT JOIN services sv ON sv.id = r.service_id
       WHERE ($1::boolean OR r.service_id = $2)
         AND ($3::text IS NULL OR r.status = $3)
         AND ($4::text IS NULL OR r.case_hash = $4)
       ORDER BY (r.is_emergency AND r.status IN ('received','in_review')) DESC, r.created_at DESC
       LIMIT 200`,
      [isAdmin, req.staff.service_id, status, codeHash],
    );
    if (codeHash && rows.length) await audit(req.staff.id, rows[0].id, 'find_by_code');
    res.json(rows.map((r) => ({
      id: r.id,
      caseCode: decryptText(r.case_code_enc),
      helpType: r.help_type,
      violenceType: r.violence_type,
      isEmergency: r.is_emergency,
      region: r.region,
      status: r.status,
      safeToCall: r.safe_to_call,
      evidenceCount: r.evidence_count,
      repliesWaiting: r.replies_waiting,
      serviceName: r.service_name,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })));
  } catch (err) { next(err); }
});

async function loadReport(id) {
  const { rows } = await query(
    `SELECT r.*, sv.name AS service_name FROM reports r
     LEFT JOIN services sv ON sv.id = r.service_id WHERE r.id = $1`,
    [id],
  );
  return rows[0];
}

const UUID = /^[0-9a-f-]{36}$/i;

// GET /api/staff/reports/:id -> full report (logged in the audit table)
router.get('/reports/:id', async (req, res, next) => {
  try {
    if (!UUID.test(req.params.id)) throw badRequest('invalid_id');
    const r = await loadReport(req.params.id);
    if (!r || !canSee(req.staff, r)) return res.status(404).json({ error: 'not_found' });

    const { rows: evidence } = await query(
      'SELECT id, media_type, mime_type, chunk_count, finished, created_at FROM evidence WHERE report_id = $1 ORDER BY created_at',
      [r.id],
    );
    const { rows: replies } = await query(
      'SELECT id, text_enc, created_at, read_at FROM report_replies WHERE report_id = $1 ORDER BY created_at',
      [r.id],
    );
    await audit(req.staff.id, r.id, 'view');
    res.json({
      id: r.id,
      caseCode: decryptText(r.case_code_enc),
      serviceName: r.service_name,
      helpType: r.help_type,
      violenceType: r.violence_type,
      isEmergency: r.is_emergency,
      region: r.region,
      occurredOn: r.occurred_on,
      when: r.occurred_when,
      description: decryptText(r.description_enc),
      contact: r.safe_to_call
        ? { safeToCall: true, phone: decryptText(r.contact_phone_enc), note: decryptText(r.contact_note_enc) }
        : { safeToCall: false },
      status: r.status,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      // text is null once she has read it (wiped)
      replies: replies.map((x) => ({ id: x.id, text: decryptText(x.text_enc), sentAt: x.created_at, readAt: x.read_at })),
      evidence: evidence.map((e) => ({
        id: e.id, mediaType: e.media_type, mimeType: e.mime_type, chunks: e.chunk_count, finished: e.finished, createdAt: e.created_at,
      })),
    });
  } catch (err) { next(err); }
});

// PATCH /api/staff/reports/:id { status }  -> she sees the new status with her case code
router.patch('/reports/:id', async (req, res, next) => {
  try {
    if (!UUID.test(req.params.id)) throw badRequest('invalid_id');
    const status = req.body.status;
    if (!STATUSES.includes(status)) throw badRequest('invalid_status');
    const r = await loadReport(req.params.id);
    if (!r || !canSee(req.staff, r)) return res.status(404).json({ error: 'not_found' });
    await query('UPDATE reports SET status = $1, updated_at = now() WHERE id = $2', [status, r.id]);
    await audit(req.staff.id, r.id, `status:${status}`);
    res.json({ id: r.id, status });
  } catch (err) { next(err); }
});

// POST /api/staff/reports/:id/replies { text } -> she sees it under More → Check a reply.
// Keep it neutral: someone may be reading over her shoulder.
router.post('/reports/:id/replies', async (req, res, next) => {
  try {
    if (!UUID.test(req.params.id)) throw badRequest('invalid_id');
    const text = String(req.body.text || '').trim().slice(0, 500);
    if (!text) throw badRequest('empty_text');
    const r = await loadReport(req.params.id);
    if (!r || !canSee(req.staff, r)) return res.status(404).json({ error: 'not_found' });
    const { rows } = await query(
      'INSERT INTO report_replies (report_id, staff_id, text_enc) VALUES ($1, $2, $3) RETURNING id, created_at',
      [r.id, req.staff.id, encryptText(text)],
    );
    await audit(req.staff.id, r.id, 'reply');
    res.status(201).json({ id: rows[0].id, text, sentAt: rows[0].created_at, readAt: null });
  } catch (err) { next(err); }
});

// GET /api/staff/evidence/:id -> the decrypted recording
// The frontend fetches it with the Authorization header, then plays it from a blob URL.
router.get('/evidence/:id', async (req, res, next) => {
  try {
    if (!UUID.test(req.params.id)) throw badRequest('invalid_id');
    const { rows: ev } = await query(
      `SELECT e.id, e.mime_type, e.report_id, r.service_id FROM evidence e
       JOIN reports r ON r.id = e.report_id WHERE e.id = $1`,
      [req.params.id],
    );
    if (!ev.length || !canSee(req.staff, ev[0])) return res.status(404).json({ error: 'not_found' });

    const { rows: chunks } = await query(
      'SELECT data FROM evidence_chunks WHERE evidence_id = $1 ORDER BY idx',
      [ev[0].id],
    );
    await audit(req.staff.id, ev[0].report_id, 'play_evidence');
    res.set('Content-Type', ev[0].mime_type);
    res.send(Buffer.concat(chunks.map((c) => decryptBuffer(c.data))));
  } catch (err) { next(err); }
});

export default router;
