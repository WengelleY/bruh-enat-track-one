import express, { Router } from 'express';
import { query } from '../db.js';
import { encryptBuffer } from '../lib/crypto.js';
import { requireSession } from '../middleware/session.js';
import { badRequest } from '../middleware/security.js';

const router = Router();
router.use(requireSession);

const ALLOWED = {
  audio: ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg'],
  video: ['video/webm', 'video/mp4'],
  photo: ['image/jpeg', 'image/png', 'image/webp'],
};
const MAX_CHUNKS = 2000;          // about 1.5 hours at 3-second chunks
const MAX_CHUNK_BYTES = '5mb';

async function ownEvidence(id, sessionId) {
  const { rows } = await query('SELECT id, finished FROM evidence WHERE id = $1 AND session_id = $2', [id, sessionId]);
  return rows[0];
}

// POST /api/evidence { mediaType, mimeType } -> { id }
router.post('/', async (req, res, next) => {
  try {
    const mediaType = req.body.mediaType;
    const mimeType = String(req.body.mimeType || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED[mediaType]) throw badRequest('invalid_media_type');
    if (!ALLOWED[mediaType].includes(mimeType)) throw badRequest('invalid_mime_type');
    const { rows } = await query(
      'INSERT INTO evidence (session_id, media_type, mime_type) VALUES ($1, $2, $3) RETURNING id',
      [req.sessionId, mediaType, mimeType],
    );
    res.status(201).json({ id: rows[0].id });
  } catch (err) { next(err); }
});

// PUT /api/evidence/:id/chunks/:idx   body = raw bytes from MediaRecorder (application/octet-stream)
// Upload a chunk every few seconds; if the recording is cut off, earlier chunks are already safe.
router.put(
  '/:id/chunks/:idx',
  express.raw({ type: '*/*', limit: MAX_CHUNK_BYTES }),
  async (req, res, next) => {
    try {
      const idx = Number(req.params.idx);
      if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_CHUNKS) throw badRequest('invalid_chunk_index');
      if (!Buffer.isBuffer(req.body) || !req.body.length) throw badRequest('empty_chunk');
      const ev = await ownEvidence(req.params.id, req.sessionId);
      if (!ev) return res.status(404).json({ error: 'not_found' });
      if (ev.finished) throw badRequest('already_finished');

      await query(
        `INSERT INTO evidence_chunks (evidence_id, idx, data) VALUES ($1, $2, $3)
         ON CONFLICT (evidence_id, idx) DO UPDATE SET data = EXCLUDED.data`,
        [req.params.id, idx, encryptBuffer(req.body)],
      );
      await query(
        'UPDATE evidence SET chunk_count = (SELECT count(*) FROM evidence_chunks WHERE evidence_id = $1) WHERE id = $1',
        [req.params.id],
      );
      res.status(204).end();
    } catch (err) { next(err); }
  },
);

// POST /api/evidence/:id/finish -> { id, chunks }
router.post('/:id/finish', async (req, res, next) => {
  try {
    const { rows } = await query(
      'UPDATE evidence SET finished = true WHERE id = $1 AND session_id = $2 RETURNING chunk_count',
      [req.params.id, req.sessionId],
    );
    if (!rows.length) return res.status(404).json({ error: 'not_found' });
    res.json({ id: req.params.id, chunks: rows[0].chunk_count });
  } catch (err) { next(err); }
});

export default router;
