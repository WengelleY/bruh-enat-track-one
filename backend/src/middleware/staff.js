import { query } from '../db.js';
import { sha256 } from '../lib/crypto.js';

export async function requireStaff(req, res, next) {
  try {
    const header = req.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) return res.status(401).json({ error: 'not_logged_in' });
    const { rows } = await query(
      `SELECT s.id, s.email, s.role, s.service_id, sv.name AS service_name
       FROM staff_sessions ss
       JOIN staff s ON s.id = ss.staff_id
       LEFT JOIN services sv ON sv.id = s.service_id
       WHERE ss.token_hash = $1 AND ss.expires_at > now()`,
      [sha256(token)],
    );
    if (!rows.length) return res.status(401).json({ error: 'not_logged_in' });
    req.staff = rows[0];
    req.staffTokenHash = sha256(token);
    next();
  } catch (err) {
    next(err);
  }
}

// Staff see only their own service's reports; admins see everything
// (including reports not sent to a particular service).
export function canSee(staff, report) {
  return staff.role === 'admin' || (staff.service_id != null && report.service_id === staff.service_id);
}
