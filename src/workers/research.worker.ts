import { env } from '../env.js';
import { prisma } from '../db/client.js';
import { dispatchAgentTask } from '../services/tasks.service.js';
import type { CreateTripBody } from '../types/index.js';

/**
 * Trigger the Python nomad-agent service to research a trip.
 *
 * - Production (Cloud Run): enqueues a Cloud Task targeting
 *   AGENT_SERVICE_URL/agent/research with X-Internal-Secret (+ OIDC token for
 *   private Cloud Run IAM). The caller MUST await this before sending the HTTP
 *   response so Cloud Run does not throttle CPU before enqueue completes.
 * - Local dev: falls back to a direct HTTP POST when Cloud Tasks is unset.
 * - On enqueue/transport failure, mark the research job as failed so the FE
 *   polling loop surfaces an error state.
 */
export async function startResearchWorker(
  tripId: string,
  userId: string,
  tripData: CreateTripBody,
): Promise<void> {
  const url = `${env.AGENT_SERVICE_URL.replace(/\/+$/, '')}/agent/research`;
  console.log(`[ResearchWorker] tripId=${tripId} userId=${userId} → POST ${url}`);

  const payload = {
    trip_id: tripId,
    user_id: userId,
    destination: tripData.destination,
    date_from: tripData.date_from ?? null,
    date_to: tripData.date_to ?? null,
    duration_days: tripData.duration_days ?? 7,
    travelers: tripData.travelers ?? '2',
    vibes: tripData.vibes ?? [],
    accommodation: tripData.accommodation ?? 'Budget Hotel',
    pace: tripData.pace ?? 'Balanced',
    budget: tripData.budget ?? 'Medium',
    preferences: tripData.preferences ?? null,
    women_solo_traveller: tripData.women_solo_traveller ?? false,
  };

  try {
    const result = await dispatchAgentTask('/agent/research', payload);
    const detail = result.taskName ?? result.status ?? 'ok';
    console.log(`[ResearchWorker] tripId=${tripId} → accepted (${result.mode}: ${detail})`);
  } catch (err) {
    // Node's global fetch throws an opaque "fetch failed" — the real reason
    // (ECONNREFUSED, ENOTFOUND, etc.) lives on err.cause. Surface it plus the
    // target URL so a connectivity issue is diagnosable from the stored error
    // instead of a useless "fetch failed".
    let message: string;
    if (err instanceof Error) {
      const cause = (err as Error & { cause?: { code?: string; message?: string } }).cause;
      const detail = cause?.code ?? cause?.message;
      message = detail ? `${err.message} (${detail}) → ${url}` : `${err.message} → ${url}`;
    } else {
      message = `Agent service unreachable → ${url}`;
    }
    console.error(`[ResearchWorker] tripId=${tripId} → failed:`, message);
    await prisma.researchJob
      .update({
        where: { tripId },
        data: { status: 'failed', error: message },
      })
      .catch((dbErr) => {
        console.error(`[ResearchWorker] tripId=${tripId} → also failed to mark job:`, dbErr);
      });
  }
}
