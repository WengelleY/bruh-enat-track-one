import { Router } from "express";
import { query } from "../db.js";
import { classify, NEEDS, REGIONS } from "../lib/classify.js";
import { askModel, llmEnabled } from "../lib/llm.js";
import { HELP_TO_CATEGORIES } from "../lib/safety.js";
import { badRequest } from "../middleware/security.js";

const router = Router();

// POST /api/classify { text }
// -> { danger, need, helpType, region, regionName, services, source }
//   danger true  -> frontend opens the Emergency screen first
//   need null    -> frontend shows "What help do you need?"
//   region null  -> frontend shows "Where are you?"
//   both known   -> frontend goes straight to "Places that can help" with `services`
// Her text is never logged or stored.
router.post("/", async (req, res, next) => {
  try {
    const text = String(req.body.text || "").trim();
    if (!text) throw badRequest("empty_text");

    const result = await classify(text, { askModel, llmEnabled });
    const helpType = result.need ? NEEDS[result.need] : null;
    const regionName = result.region ? REGIONS[result.region] : null;

    let services = [];
    if (helpType && regionName) {
      const { rows } = await query(
        `SELECT id, name, category, region, phone, address, hours, languages, notes, verified
         FROM services WHERE category = ANY($1) AND (region = 'national' OR region = $2)
         ORDER BY (region = 'national') ASC, verified DESC, name LIMIT 6`,
        [HELP_TO_CATEGORIES[helpType], regionName],
      );
      services = rows;
    }

    res.json({
      danger: result.danger,
      need: result.need,
      helpType,
      region: result.region,
      regionName,
      services,
      source: result.source,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
