import { prisma } from '../db/client.js';

const PUBLIC_STATUSES = ['ready', 'active', 'completed'] as const;

export async function getPublicTripFull(tripId: string) {
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, isPublic: true, status: { in: [...PUBLIC_STATUSES] } },
    include: {
      days: {
        orderBy: { dayNumber: 'asc' },
        include: { stops: { orderBy: { sortOrder: 'asc' } } },
      },
    },
  });
  if (!trip) return null;
  const {
    days,
    userId: _userId,
    preferences: _preferences,
    womenSoloTraveller: _womenSoloTraveller,
    dateFrom: _dateFrom,
    dateTo: _dateTo,
    budget: _budget,
    accommodation: _accommodation,
    ...tripData
  } = trip;
  return { trip: tripData, days };
}
