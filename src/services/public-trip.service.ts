import { prisma } from '../db/client.js';

const PUBLIC_STATUSES = ['ready', 'active', 'completed'] as const;

export async function getPublicTripFull(tripId: string) {
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, status: { in: [...PUBLIC_STATUSES] } },
    include: {
      days: {
        orderBy: { dayNumber: 'asc' },
        include: { stops: { orderBy: { sortOrder: 'asc' } } },
      },
    },
  });
  if (!trip) return null;
  const { days, userId: _userId, ...tripData } = trip;
  return { trip: tripData, days };
}
