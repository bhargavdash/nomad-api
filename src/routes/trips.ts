import { Router } from 'express';
import { z } from 'zod';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { authMiddleware } from '../middleware/auth.js';
import * as tripService from '../services/trip.service.js';
import { startResearchWorker } from '../workers/research.worker.js';
import { startRefineWorker } from '../workers/refine.worker.js';
import * as refineService from '../services/refine.service.js';
import { devLog, devWarn } from '../utils/log.js';
import { isUuid } from '../utils/validate.js';

// Key by userId so each authenticated user gets their own independent 10/hour
// bucket. IP-based keying is unfair for users behind shared NAT and less
// meaningful for mobile clients that change IPs frequently. auth runs before
// this limiter so req.userId is guaranteed to be populated.
function userRateKey(req: { userId?: string; ip?: string }): string {
  if (req.userId) return req.userId;
  return ipKeyGenerator(req.ip ?? 'unknown');
}

const tripCreationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => userRateKey(req as typeof req & { userId?: string }),
  message: { error: 'Trip creation limit reached. Try again in an hour.' },
});

const router = Router();

function paramStr(val: string | string[]): string {
  return Array.isArray(val) ? val[0] : val;
}

// Request validation schema (matches frontend tripPlanStore shape)
const createTripSchema = z.object({
  destination: z.string().trim().min(1).max(150),
  date_from: z.string().nullable().optional(),
  date_to: z.string().nullable().optional(),
  duration_days: z.number().int().min(1).max(30).optional(),
  travelers: z
    .string()
    .regex(/^\d+$/, 'travelers must be a positive integer')
    .refine((v) => {
      const n = Number(v);
      return n >= 1 && n <= 10;
    }, 'travelers must be between 1 and 10')
    .optional(),
  vibes: z.array(z.string().trim().min(1).max(50)).max(15).optional(),
  accommodation: z.enum(['Hostel', 'Budget Hotel', 'Luxury Hotel', 'Airbnb / Homestay']).optional(),
  pace: z.enum(['Slow & Soulful', 'Balanced', 'Action-Packed']).optional(),
  budget: z.enum(['Low', 'Medium', 'High', 'Very-High']).optional(),
  preferences: z.string().trim().max(1000).optional(),
  women_solo_traveller: z.boolean().optional(),
});

const updateTripSchema = z
  .object({
    status: z.enum(['ready', 'active', 'completed', 'archived']).optional(),
    is_public: z.boolean().optional(),
  })
  .refine((d) => d.status !== undefined || d.is_public !== undefined, {
    message: 'At least one field must be provided',
  });

// POST /api/v1/trips — create trip + start research
router.post('/', authMiddleware, tripCreationLimiter, async (req, res) => {
  devLog('[POST /trips] userId:', req.userId);
  devLog('[POST /trips] body:', JSON.stringify(req.body, null, 2));

  const parsed = createTripSchema.safeParse(req.body);
  if (!parsed.success) {
    devWarn('[POST /trips] Validation failed:', parsed.error.flatten());
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  devLog('[POST /trips] Validated data:', JSON.stringify(parsed.data, null, 2));

  const { trip, researchJob } = await tripService.createTrip(req.userId!, parsed.data);

  devLog('[POST /trips] Created trip id:', trip.id, '| researchJob id:', researchJob.id);

  // Await enqueue/dispatch before replying so Cloud Run keeps CPU allocated.
  await startResearchWorker(trip.id, req.userId!, parsed.data);

  res.status(201).json({ trip, research_job: researchJob });
});

// GET /api/v1/trips — list user's trips
router.get('/', authMiddleware, async (req, res) => {
  const status = req.query.status as string | undefined;
  const userTrips = await tripService.listUserTrips(req.userId!, status);
  res.json({ trips: userTrips });
});

// GET /api/v1/trips/:id — get trip summary
router.get('/:id', authMiddleware, async (req, res) => {
  const tripId = paramStr(req.params.id);
  if (!isUuid(tripId)) {
    res.status(400).json({ error: 'Invalid ID format' });
    return;
  }
  const trip = await tripService.getTripById(req.userId!, tripId);
  if (!trip) {
    res.status(404).json({ error: 'Trip not found' });
    return;
  }
  res.json({ trip });
});

// GET /api/v1/trips/:id/full — get trip with all days and stops
router.get('/:id/full', authMiddleware, async (req, res) => {
  const tripId = paramStr(req.params.id);
  if (!isUuid(tripId)) {
    res.status(400).json({ error: 'Invalid ID format' });
    return;
  }
  const result = await tripService.getTripFull(req.userId!, tripId);
  if (!result) {
    res.status(404).json({ error: 'Trip not found' });
    return;
  }
  res.json(result);
});

// PATCH /api/v1/trips/:id — update trip
router.patch('/:id', authMiddleware, async (req, res) => {
  const tripId = paramStr(req.params.id);
  if (!isUuid(tripId)) {
    res.status(400).json({ error: 'Invalid ID format' });
    return;
  }
  const parsed = updateTripSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const updated = await tripService.updateTrip(req.userId!, tripId, {
    ...(parsed.data.status !== undefined && { status: parsed.data.status }),
    ...(parsed.data.is_public !== undefined && { isPublic: parsed.data.is_public }),
  });
  if (!updated) {
    res.status(404).json({ error: 'Trip not found' });
    return;
  }
  res.json({ trip: updated });
});

// DELETE /api/v1/trips/:id — delete trip
router.delete('/:id', authMiddleware, async (req, res) => {
  const tripId = paramStr(req.params.id);
  if (!isUuid(tripId)) {
    res.status(400).json({ error: 'Invalid ID format' });
    return;
  }
  const deleted = await tripService.deleteTrip(req.userId!, tripId);
  if (!deleted) {
    res.status(404).json({ error: 'Trip not found' });
    return;
  }
  res.json({ deleted: true });
});

const refineLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => userRateKey(req as typeof req & { userId?: string }),
  message: { error: 'Refine limit reached. Try again in a few minutes.' },
});

const refineSchema = z.object({
  instruction: z.string().trim().min(1).max(2000),
});

// POST /api/v1/trips/:id/refine — targeted itinerary refine (FI-1)
router.post('/:id/refine', authMiddleware, refineLimiter, async (req, res) => {
  const tripId = paramStr(req.params.id);
  if (!isUuid(tripId)) {
    res.status(400).json({ error: 'Invalid ID format' });
    return;
  }
  const parsed = refineSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const built = await refineService.buildRefinePayload(
    req.userId!,
    tripId,
    parsed.data.instruction,
  );
  if (!built.ok) {
    res.status(built.status).json({ error: built.error });
    return;
  }

  try {
    await refineService.markRefineJobStarted(tripId);
  } catch (err) {
    devWarn('[POST /trips/:id/refine] failed to reset research job', err);
    res.status(500).json({ error: 'Could not start refine job' });
    return;
  }

  // Await enqueue/dispatch before replying so Cloud Run keeps CPU allocated.
  await startRefineWorker(built.payload);
  res.status(202).json({ accepted: true, trip_id: tripId, mode: 'refine' });
});

const updateStopSchema = z.object({
  locked: z.boolean().optional(),
  name: z.string().trim().min(1).max(150).optional(),
  description: z.string().trim().max(2000).optional(),
  time: z.string().trim().max(20).optional(),
  ampm: z.enum(['AM', 'PM']).optional(),
  visited: z.boolean().optional(),
});

// PATCH /api/v1/trips/:id/stops/:stopId — lock/edit a stop
router.patch('/:id/stops/:stopId', authMiddleware, async (req, res) => {
  const tripId = paramStr(req.params.id);
  const stopId = paramStr(req.params.stopId);
  if (!isUuid(tripId) || !isUuid(stopId)) {
    res.status(400).json({ error: 'Invalid ID format' });
    return;
  }

  const parsed = updateStopSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const stop = await tripService.updateStop(req.userId!, tripId, stopId, parsed.data);

  if (!stop) {
    res.status(404).json({ error: 'Stop not found' });
    return;
  }

  res.json({ stop });
});

// DELETE /api/v1/trips/:id/stops/:stopId — remove a stop
router.delete('/:id/stops/:stopId', authMiddleware, async (req, res) => {
  const tripId = paramStr(req.params.id);
  const stopId = paramStr(req.params.stopId);
  if (!isUuid(tripId) || !isUuid(stopId)) {
    res.status(400).json({ error: 'Invalid ID format' });
    return;
  }

  const deleted = await tripService.deleteStop(req.userId!, tripId, stopId);

  if (!deleted) {
    res.status(404).json({ error: 'Stop not found' });
    return;
  }

  res.json({ deleted: true });
});

export default router;
