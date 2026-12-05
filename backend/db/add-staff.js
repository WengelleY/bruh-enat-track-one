// Create a staff login.
//   node db/add-staff.js <email> <password> <serviceId>   staff of one service
//   node db/add-staff.js <email> <password> admin         sees all reports
// List service ids with: SELECT id, name FROM services;
import { pool } from '../src/db.js';
import { hashPassword } from '../src/lib/passwords.js';

const [email, password, target] = process.argv.slice(2);
if (!email || !password || !target) {
  console.log('Usage: node db/add-staff.js <email> <password> <serviceId|admin>');
  process.exit(1);
}
const isAdmin = target === 'admin';
try {
  const hash = await hashPassword(password);
  await pool.query(
    `INSERT INTO staff (email, password_hash, service_id, role) VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash,
       service_id = EXCLUDED.service_id, role = EXCLUDED.role`,
    [email.trim().toLowerCase(), hash, isAdmin ? null : Number(target), isAdmin ? 'admin' : 'staff'],
  );
  console.log(`Staff login ready for ${email} (${isAdmin ? 'admin' : `service ${target}`}).`);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
