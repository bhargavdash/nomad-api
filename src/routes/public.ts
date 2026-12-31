import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { ipKeyGenerator } from 'express-rate-limit';
import { getPublicTripFull } from '../services/public-trip.service.js';
import { isUuid } from '../utils/validate.js';

const router = Router();

const publicTripLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip ?? 'unknown'),
  message: { error: 'Too many requests, please slow down.' },
});

function paramStr(val: string | string[]): string {
  return Array.isArray(val) ? val[0] : val;
}

// GET /api/v1/public/trips/:id/full — unlisted public read (FI-7)
router.get('/trips/:id/full', publicTripLimiter, async (req, res) => {
  const tripId = paramStr(req.params.id);
  if (!isUuid(tripId)) {
    res.status(404).json({ error: 'Trip not found' });
    return;
  }
  const result = await getPublicTripFull(tripId);
  if (!result) {
    res.status(404).json({ error: 'Trip not found' });
    return;
  }
  res.json(result);
});

export default router;
