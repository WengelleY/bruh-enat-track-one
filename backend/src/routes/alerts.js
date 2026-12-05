import { Router } from 'express';
import { query } from '../db.js';
import { decryptText } from '../lib/crypto.js';
import { sendSms } from '../lib/sms.js';
import { smsFor } from '../lib/messages.js';
import { ALERT_TYPES } from '../lib/safety.js';
import { requireSession } from '../middleware/session.js';
import { badRequest } from '../middleware/security.js';

const router = Router();
router.use(requireSession);

// POST /api/alerts { type, lat?, lng? }
//   type "silent"  = she held the sun: each trusted person gets THEIR saved message
//   any other type = everyone gets that message (e.g. a button on the Emergency screen)
router.post('/', async (req, res, next) => {
  try {
    const type = req.body.type;
    if (!ALERT_TYPES.includes(type)) throw badRequest('invalid_type');

    const [{ rows: contacts }, { rows: me }] = await Promise.all([
      query('SELECT label_enc, phone_enc, message FROM circle_contacts WHERE session_id = $1 ORDER BY created_at', [req.sessionId]),
      query('SELECT display_name_enc FROM sessions WHERE id = $1', [req.sessionId]),
    ]);
    if (!contacts.length) throw badRequest('circle_empty');
    const name = decryptText(me[0]?.display_name_enc);

    const outgoing = contacts.map((c, i) => ({
      label: `Person ${i + 1}`, // never send names back to the phone
      phone: decryptText(c.phone_enc),
      text: smsFor(type === 'silent' ? c.message : type, name, req.body.lat, req.body.lng),
    }));
    // Send to everyone at once; one failure must not stop the others.
    const results = await Promise.allSettled(outgoing.map((o) => sendSms(o.phone, o.text)));
    const sent = results.filter((r) => r.status === 'fulfilled' && r.value.ok).length;

    await query('INSERT INTO alerts (session_id, type, sent_count) VALUES ($1, $2, $3)', [req.sessionId, type, sent]);
    // messages: what each trusted person received (her own data, shown in the demo's receiver tab)
    res.status(201).json({
      sent,
      total: contacts.length,
      sentAt: new Date().toISOString(),
      messages: outgoing.map((o) => ({ label: o.label, text: o.text })),
    });
  } catch (err) { next(err); }
});

export default router;
