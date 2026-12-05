import { Router } from 'express';
import { query } from '../db.js';
import { HELP_TO_CATEGORIES } from '../lib/safety.js';

const router = Router();
const CATEGORIES = ['police', 'legal', 'health', 'counselling', 'shelter', 'one_stop', 'hotline'];

// GET /api/services?region=Addis%20Ababa&help=health
//   help:     legal | health | counselling | shelter   (what she picked on "What help do you need?")
//   category: one exact category (for the full directory screen)
router.get('/', async (req, res, next) => {
  try {
    const region = req.query.region ? String(req.query.region).slice(0, 60) : null;
    let categories = null;
    if (HELP_TO_CATEGORIES[req.query.help]) categories = HELP_TO_CATEGORIES[req.query.help];
    else if (CATEGORIES.includes(req.query.category)) categories = [req.query.category];

    const { rows } = await query(
      `SELECT id, name, category, region, phone, address, hours, languages, notes, verified, last_verified
       FROM services
       WHERE ($1::text IS NULL OR region = 'national' OR region = $1)
         AND ($2::text[] IS NULL OR category = ANY($2))
       ORDER BY (region = 'national') ASC, verified DESC, name`,
      [region, categories],
    );
    res.json(rows);
  } catch (err) { next(err); }
});

export default router;
