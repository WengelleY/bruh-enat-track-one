// Creates tables and loads seed data: npm run db:setup
import { readFile } from 'node:fs/promises';
import { pool } from '../src/db.js';

const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
const seed = await readFile(new URL('./seed.sql', import.meta.url), 'utf8');

try {
  await pool.query(schema);
  await pool.query(seed);
  console.log('Database ready: tables created and seed data loaded.');
} finally {
  await pool.end();
}
