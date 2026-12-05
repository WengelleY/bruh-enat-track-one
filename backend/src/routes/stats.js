import { Router } from "express";
import { query } from "../db.js";
import { suppress } from "../lib/stats.js";

const router = Router();
// Only reports where she ticked "count my answers in anonymous statistics" are counted,
// and only type, help, region and month (no names, phone numbers or free text).
// All counts are shown by default. To hide groups smaller than N (e.g. for public release), set STATS_MIN_COUNT=N.
const MIN = Math.max(1, Number(process.env.STATS_MIN_COUNT || 1));
const TYPES = ["physical", "sexual", "emotional", "economic", "other"];

async function grouped(expr) {
  const { rows } = await query(
    `SELECT ${expr} AS key, count(*)::int AS count FROM reports WHERE consent_research GROUP BY 1 ORDER BY count DESC`,
  );
  return suppress(
    rows.filter((r) => r.key != null),
    MIN,
  );
}

// GET /api/stats
router.get("/", async (req, res, next) => {
  try {
    const [
      { rows: totalRows },
      { rows: cross },
      byViolenceType,
      byHelpType,
      byRegion,
      monthly,
    ] = await Promise.all([
      query("SELECT count(*)::int AS n FROM reports WHERE consent_research"),
      // region x type of violence (a report with no type counts as "other", no region as "Not given")
      query(
        `SELECT COALESCE(region, 'Not given') AS region, COALESCE(violence_type, 'other') AS type, count(*)::int AS count
         FROM reports WHERE consent_research GROUP BY 1, 2`,
      ),
      grouped(`COALESCE(violence_type, 'other')`),
      grouped("help_type"),
      grouped(`COALESCE(region, 'Not given')`),
      query(
        `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS key, count(*)::int AS count FROM reports
         WHERE consent_research AND created_at >= date_trunc('month', now()) - interval '11 months'
         GROUP BY 1 ORDER BY 1`,
      ).then((r) => suppress(r.rows, MIN)),
    ]);

    // Build the table: one row per region, one column per type, plus a total
    const regions = {};
    for (const c of cross) {
      regions[c.region] ??= Object.fromEntries(TYPES.map((t) => [t, 0]));
      regions[c.region][c.type] = c.count;
    }
    const table = Object.entries(regions)
      .map(([region, counts]) => {
        const total = TYPES.reduce((sum, t) => sum + counts[t], 0);
        const cells = Object.fromEntries(
          TYPES.map((t) => [t, counts[t] >= MIN ? counts[t] : null]),
        );
        return { region, ...cells, total: total >= MIN ? total : null };
      })
      .sort((a, b) => (b.total ?? 0) - (a.total ?? 0));

    const total = totalRows[0].n;
    res.json({
      note: "Only reports where she agreed to be counted. No names, no phone numbers, no free text.",
      minCount: MIN,
      total: total >= MIN ? total : null,
      types: TYPES,
      table,
      byViolenceType,
      byHelpType,
      byRegion,
      byMonth: monthly,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
