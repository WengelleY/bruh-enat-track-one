import { Router } from 'express';
import { query, pool } from '../db.js';
import { encryptText, decryptText, sha256 } from '../lib/crypto.js';
import { newCaseCode, normaliseCaseCode } from '../lib/caseCode.js';
import { VIOLENCE_TYPES, HELP_TYPES, HELP_TO_CATEGORIES, normalisePhone, isDanger } from '../lib/safety.js';
import { requireSession, optionalSessionId } from '../middleware/session.js';
import { badRequest } from '../middleware/security.js';

const router = Router();

function parseDate(value) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw badRequest('invalid_date');
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d > new Date()) throw badRequest('invalid_date');
  return value;
}

function optionalOneOf(value, allowed, error) {
  if (value == null || value === '') return null;
  if (!allowed.includes(value)) throw badRequest(error);
  return value;
}

// POST /api/reports  (every field is optional; she can send just a few words)
// {
//   serviceId?,        the service card she pressed "Send a report" on
//   helpType?,         legal | health | counselling | shelter
//   violenceType?,     physical | sexual | emotional | economic | other
//   isEmergency?,      true when sent from "Emergency report"
//   region?, when? (today | this_week | earlier), occurredOn? (YYYY-MM-DD), description?,
//   safeToCall?,       false (default) = staff must NOT call her
//   contactPhone?, contactNote?   e.g. "after 6pm, say you are from the clinic"
//   trustedContactId?  "Contact my trusted person": the server looks up that person's
//                      name and number (needs her session token), so they never touch the phone
//   consentResearch?   false (default)
// }
// -> { caseCode, service, services }
router.post('/', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const b = req.body || {};
    const helpType = optionalOneOf(b.helpType, HELP_TYPES, 'invalid_help_type');
    const violenceType = optionalOneOf(b.violenceType, VIOLENCE_TYPES, 'invalid_violence_type');
    const region = b.region ? String(b.region).trim().slice(0, 60) : null;
    const occurredOn = parseDate(b.occurredOn);
    const when = optionalOneOf(b.when, ['today', 'this_week', 'earlier'], 'invalid_when');
    const description = b.description ? String(b.description).slice(0, 5000) : null;
    const consent = b.consentResearch === true;
    const safeToCall = b.safeToCall === true;
    const contactNote = safeToCall && b.contactNote ? String(b.contactNote).slice(0, 200) : null;
    // Note: when she picks "Contact my trusted person", the frontend sends that person's
    // number as contactPhone and says so in contactNote.
    let contactPhone = null;
    let note = contactNote;
    if (safeToCall && b.trustedContactId) {
      if (!/^[0-9a-f-]{36}$/i.test(String(b.trustedContactId))) throw badRequest('invalid_trusted_contact');
      const sessionId = await optionalSessionId(req);
      if (!sessionId) throw badRequest('no_session');
      const { rows: tc } = await query(
        'SELECT label_enc, phone_enc FROM circle_contacts WHERE id = $1 AND session_id = $2',
        [b.trustedContactId, sessionId],
      );
      if (!tc.length) throw badRequest('invalid_trusted_contact');
      contactPhone = decryptText(tc[0].phone_enc);
      note = `This is her trusted person (${decryptText(tc[0].label_enc)}). Ask for them by name. Do not call her own phone.`;
    } else if (safeToCall) {
      contactPhone = normalisePhone(b.contactPhone);
      if (!contactPhone) throw badRequest('invalid_phone');
    }
    // Flag as emergency if she said so, or if what she wrote contains danger words.
    const isEmergency = b.isEmergency === true || isDanger(description);

    let service = null;
    if (b.serviceId != null) {
      const { rows } = await query('SELECT id, name, phone FROM services WHERE id = $1', [Number(b.serviceId)]);
      if (!rows.length) throw badRequest('invalid_service');
      service = rows[0];
    }

    await client.query('BEGIN');
    let caseCode;
    let reportId;
    for (let attempt = 0; attempt < 5 && !reportId; attempt++) {
      caseCode = newCaseCode();
      const { rows } = await client.query(
        `INSERT INTO reports (case_hash, case_code_enc, service_id, help_type, violence_type, is_emergency,
                              region, occurred_on, description_enc, safe_to_call, contact_phone_enc,
                              contact_note_enc, consent_research, occurred_when)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT (case_hash) DO NOTHING RETURNING id`,
        [sha256(caseCode), encryptText(caseCode), service?.id ?? null, helpType, violenceType, isEmergency,
         region, occurredOn, encryptText(description), safeToCall, encryptText(contactPhone),
         encryptText(note), consent, when],
      );
      reportId = rows[0]?.id;
    }
    if (!reportId) throw new Error('could not create case code');

    if (consent) {
      // Month only, no free text, no link back to the report.
      await client.query(
        `INSERT INTO research_stats (violence_type, help_type, region, month)
         VALUES ($1, $2, $3, date_trunc('month', COALESCE($4::date, now()))::date)`,
        [violenceType, helpType, region, occurredOn],
      );
    }
    await client.query('COMMIT');

    // Other places that can help, for the "Report received" screen
    const categories = helpType ? HELP_TO_CATEGORIES[helpType] : ['legal', 'one_stop', 'health', 'counselling'];
    const { rows: services } = await query(
      `SELECT id, name, category, phone, address, hours, languages, notes FROM services
       WHERE category = ANY($1) AND (region = 'national' OR region = $2) AND id IS DISTINCT FROM $3
       ORDER BY verified DESC, name LIMIT 4`,
      [categories, region, service?.id ?? null],
    );
    res.status(201).json({ caseCode, service, services });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

// POST /api/reports/check { code } -> { status, serviceName, replies: [{ text, sentAt }] }
// "Check a reply": returns unread staff replies ONCE, then wipes their text, so a reply
// can't be read again by someone who later gets hold of the phone or the code.
router.post('/check', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const code = normaliseCaseCode(req.body.code);
    if (!code) throw badRequest('invalid_case_code');
    const { rows } = await client.query(
      `SELECT r.id, r.status, s.name AS service_name FROM reports r
       LEFT JOIN services s ON s.id = r.service_id WHERE r.case_hash = $1`,
      [sha256(code)],
    );
    if (!rows.length) return res.status(404).json({ error: 'not_found' });
    const report = rows[0];

    await client.query('BEGIN');
    const { rows: unread } = await client.query(
      `SELECT id, text_enc, created_at FROM report_replies
       WHERE report_id = $1 AND read_at IS NULL ORDER BY created_at FOR UPDATE`,
      [report.id],
    );
    if (unread.length) {
      await client.query(
        'UPDATE report_replies SET read_at = now(), text_enc = NULL WHERE id = ANY($1)',
        [unread.map((r) => r.id)],
      );
    }
    await client.query('COMMIT');

    res.json({
      status: report.status,
      serviceName: report.service_name,
      replies: unread.map((r) => ({ text: decryptText(r.text_enc), sentAt: r.created_at })),
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

// GET /api/reports/:caseCode -> { status, serviceName, createdAt, updatedAt }
router.get('/:caseCode', async (req, res, next) => {
  try {
    const code = normaliseCaseCode(req.params.caseCode);
    if (!code) throw badRequest('invalid_case_code');
    const { rows } = await query(
      `SELECT r.status, r.created_at, r.updated_at, s.name AS service_name
       FROM reports r LEFT JOIN services s ON s.id = r.service_id WHERE r.case_hash = $1`,
      [sha256(code)],
    );
    if (!rows.length) return res.status(404).json({ error: 'not_found' });
    const r = rows[0];
    res.json({ status: r.status, serviceName: r.service_name, createdAt: r.created_at, updatedAt: r.updated_at });
  } catch (err) { next(err); }
});

// POST /api/reports/:caseCode/evidence { evidenceId }  (attach a recording she made to her report)
router.post('/:caseCode/evidence', requireSession, async (req, res, next) => {
  try {
    const code = normaliseCaseCode(req.params.caseCode);
    if (!code) throw badRequest('invalid_case_code');
    const { rows: report } = await query('SELECT id FROM reports WHERE case_hash = $1', [sha256(code)]);
    if (!report.length) return res.status(404).json({ error: 'not_found' });
    const { rowCount } = await query(
      'UPDATE evidence SET report_id = $1 WHERE id = $2 AND session_id = $3',
      [report[0].id, req.body.evidenceId, req.sessionId],
    );
    if (!rowCount) return res.status(404).json({ error: 'evidence_not_found' });
    res.status(204).end();
  } catch (err) { next(err); }
});

export default router;
