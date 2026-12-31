import { prisma } from '../db/client.js';
import { failJobIfStale } from './research.service.js';
import type { Prisma } from '@prisma/client';
import type { SourceType } from '../types/index.js';

const SOURCES: ReadonlySet<string> = new Set(['youtube', 'reddit', 'blog', 'maps']);
const PACES = new Set(['Slow & Soulful', 'Balanced', 'Action-Packed']);
const BUDGETS = new Set(['Low', 'Medium', 'High', 'Very-High']);
const STAYS = new Set(['Hostel', 'Budget Hotel', 'Luxury Hotel', 'Airbnb / Homestay']);

export type RefineAgentPayload = {
  trip_id: string;
  user_id: string;
  destination: string;
  date_from: string | null;
  date_to: string | null;
  duration_days: number;
  travelers: string;
  vibes: string[];
  accommodation: string;
  pace: string;
  budget: string;
  preferences: string | null;
  women_solo_traveller: boolean;
  instruction: string;
  current_itinerary: Record<string, unknown>;
  locked_stop_ids: string[];
};

function asSource(value: string | null): SourceType {
  if (value && SOURCES.has(value)) return value as SourceType;
  return 'maps';
}

function asStayByCity(value: Prisma.JsonValue | null): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'string' && v.trim()) out[k] = v;
  }
  return out;
}

function asDiscoveries(value: Prisma.JsonValue): unknown[] {
  return Array.isArray(value) ? value : [];
}

export async function buildRefinePayload(
  userId: string,
  tripId: string,
  instruction: string,
): Promise<
  { ok: true; payload: RefineAgentPayload } | { ok: false; status: 404 | 409; error: string }
> {
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, userId },
    include: {
      days: {
        orderBy: { dayNumber: 'asc' },
        include: { stops: { orderBy: { sortOrder: 'asc' } } },
      },
      researchJob: true,
    },
  });

  if (!trip) return { ok: false, status: 404, error: 'Trip not found' };
  if (trip.status !== 'ready') {
    return { ok: false, status: 409, error: 'Trip must be ready before refining' };
  }
  if (!trip.days.length) {
    return { ok: false, status: 409, error: 'No itinerary to refine' };
  }

  const job = trip.researchJob ? await failJobIfStale(trip.researchJob) : null;
  if (
    job &&
    (job.status === 'researching' || job.status === 'building' || job.status === 'pending')
  ) {
    return { ok: false, status: 409, error: 'A research or refine job is already in flight' };
  }

  const locked_stop_ids = trip.days.flatMap((d) =>
    d.stops.filter((s) => s.locked).map((s) => s.id),
  );

  const current_itinerary = {
    destination: trip.destination,
    stats_places: trip.statsPlaces,
    stats_tips: trip.statsTips,
    stats_photo_stops: trip.statsPhotoStops,
    route_summary: trip.routeSummary,
    transport_strategy: trip.transportStrategy,
    seasonal_tips: trip.seasonalTips,
    stay_by_city: asStayByCity(trip.stayByCity),
    budget_estimate: trip.budgetEstimate,
    currency_advice: trip.currencyAdvice,
    discoveries: asDiscoveries(job?.discoveries ?? []),
    days: trip.days.map((d) => ({
      dayNumber: d.dayNumber,
      city: d.city,
      title: d.title,
      description: d.description ?? d.title,
      highlights: d.highlights,
      stops: d.stops.map((s) => ({
        id: s.id,
        sortOrder: s.sortOrder,
        time: s.time,
        ampm: s.ampm,
        duration: s.duration,
        name: s.name,
        description: s.description ?? s.name,
        source: asSource(s.source),
        tags: s.tags.length ? s.tags : ['place'],
        locked: s.locked,
      })),
    })),
  };

  const payload: RefineAgentPayload = {
    trip_id: trip.id,
    user_id: userId,
    destination: trip.destination,
    date_from: trip.dateFrom,
    date_to: trip.dateTo,
    duration_days: trip.durationDays ?? trip.days.length,
    travelers: trip.travelers && /^\d+$/.test(trip.travelers) ? trip.travelers : '2',
    vibes: trip.vibes,
    accommodation:
      trip.accommodation && STAYS.has(trip.accommodation) ? trip.accommodation : 'Budget Hotel',
    pace: trip.pace && PACES.has(trip.pace) ? trip.pace : 'Balanced',
    budget: trip.budget && BUDGETS.has(trip.budget) ? trip.budget : 'Medium',
    preferences: trip.preferences,
    women_solo_traveller: trip.womenSoloTraveller,
    instruction,
    current_itinerary,
    locked_stop_ids,
  };

  return { ok: true, payload };
}

export async function markRefineJobStarted(tripId: string) {
  return prisma.researchJob.upsert({
    where: { tripId },
    create: {
      tripId,
      status: 'building',
      phase: 5,
      progress: 10,
      message: 'REFINING YOUR ITINERARY...',
      error: null,
      startedAt: new Date(),
    },
    update: {
      status: 'building',
      phase: 5,
      progress: 10,
      message: 'REFINING YOUR ITINERARY...',
      error: null,
      startedAt: new Date(),
      completedAt: null,
    },
  });
}
