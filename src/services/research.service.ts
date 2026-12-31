import { prisma } from '../db/client.js';
import type { Prisma, ResearchJob } from '@prisma/client';

const ACTIVE_JOB_STATUSES = new Set(['pending', 'researching', 'building']);
export const STALE_JOB_TTL_MS = 10 * 60 * 1000;

export async function getResearchJob(tripId: string) {
  return prisma.researchJob.findUnique({
    where: { tripId },
  });
}

export async function updateResearchJob(tripId: string, data: Prisma.ResearchJobUpdateInput) {
  return prisma.researchJob.update({
    where: { tripId },
    data,
  });
}

/**
 * Lazy staleness recovery for Cloud Run multi-instance / scale-to-zero.
 *
 * Replaces the old boot-time `recoverStaleJobs()` sweep which would kill live
 * jobs whenever Cloud Run started a new container on scale-out. If a job has
 * stayed in an active state beyond STALE_JOB_TTL_MS, mark it failed on read.
 */
export async function failJobIfStale(job: ResearchJob): Promise<ResearchJob> {
  if (!ACTIVE_JOB_STATUSES.has(job.status)) {
    return job;
  }
  const referenceTime = job.startedAt ?? job.createdAt;
  if (Date.now() - referenceTime.getTime() <= STALE_JOB_TTL_MS) {
    return job;
  }

  const message = 'Research job timed out. Please try again.';
  console.warn(`[nomad-api] Marking stale research job ${job.id} (trip ${job.tripId}) as failed`);
  return prisma.researchJob.update({
    where: { id: job.id },
    data: { status: 'failed', error: message, message },
  });
}
