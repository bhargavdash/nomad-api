import { prisma } from '../db/client.js';
import type { CreateTripBody } from '../types/index.js';

export async function createTrip(userId: string, body: CreateTripBody) {
  const trip = await prisma.trip.create({
    data: {
      userId,
      destination: body.destination,
      dateFrom: body.date_from ?? null,
      dateTo: body.date_to ?? null,
      durationDays: body.duration_days ?? null,
      travelers: body.travelers ?? null,
      vibes: body.vibes ?? [],
      accommodation: body.accommodation ?? null,
      pace: body.pace ?? null,
      budget: body.budget ?? null,
      preferences: body.preferences ?? null,
      womenSoloTraveller: body.women_solo_traveller ?? false,
      status: 'researching',
    },
  });

  const researchJob = await prisma.researchJob.create({
    data: {
      tripId: trip.id,
      status: 'pending',
      phase: 0,
      progress: 0,
      message: 'Starting research...',
    },
  });

  return { trip, researchJob };
}

export async function listUserTrips(userId: string, status?: string) {
  return prisma.trip.findMany({
    where: {
      userId,
      ...(status && { status }),
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getTripById(userId: string, tripId: string) {
  return prisma.trip.findFirst({
    where: { id: tripId, userId },
  });
}

export async function getTripFull(userId: string, tripId: string) {
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, userId },
    include: {
      days: {
        orderBy: { dayNumber: 'asc' },
        include: {
          stops: {
            orderBy: { sortOrder: 'asc' },
          },
        },
      },
    },
  });

  if (!trip) return null;

  // Images are resolved once, at build time, by the agent (the single image
  // writer) and stored on the trip/day rows. This read path never resolves or
  // mutates imagery — so there is no read/write race and read latency is
  // constant. A null URL is fine: the frontend shows a deterministic fallback.
  const { days, ...tripData } = trip;
  return { trip: tripData, days };
}

export async function updateTrip(
  userId: string,
  tripId: string,
  data: { status?: string; isPublic?: boolean },
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.trip.findFirst({
      where: { id: tripId, userId },
    });
    if (!existing) return null;

    if (data.status === 'active') {
      await tx.trip.updateMany({
        where: { userId, status: 'active', NOT: { id: tripId } },
        data: { status: 'ready' },
      });
    }

    return tx.trip.update({
      where: { id: tripId },
      data,
    });
  });
}

export async function deleteTrip(userId: string, tripId: string) {
  const existing = await prisma.trip.findFirst({
    where: { id: tripId, userId },
  });
  if (!existing) return null;

  return prisma.trip.delete({
    where: { id: tripId },
  });
}

export async function updateStop(
  userId: string,
  tripId: string,
  stopId: string,
  data: {
    locked?: boolean;
    name?: string;
    description?: string;
    time?: string;
    ampm?: string;
    visited?: boolean;
  },
) {
  // Verify the stop belongs to a trip owned by this user
  const stop = await prisma.stop.findFirst({
    where: { id: stopId, tripId },
    include: { trip: { select: { userId: true } } },
  });
  if (!stop || stop.trip.userId !== userId) return null;

  return prisma.stop.update({
    where: { id: stopId },
    data,
  });
}

export async function deleteStop(userId: string, tripId: string, stopId: string) {
  const stop = await prisma.stop.findFirst({
    where: { id: stopId, tripId },
    include: { trip: { select: { userId: true } } },
  });
  if (!stop || stop.trip.userId !== userId) return null;

  return prisma.stop.delete({ where: { id: stopId } });
}
