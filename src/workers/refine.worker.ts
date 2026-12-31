import { env } from '../env.js';
import { prisma } from '../db/client.js';
import { dispatchAgentTask } from '../services/tasks.service.js';
import type { RefineAgentPayload } from '../services/refine.service.js';

/**
 * Dispatch a refine job to nomad-agent /agent/refine.
 *
 * Uses Cloud Tasks in production (or direct HTTP locally). The caller MUST
 * await this before sending the HTTP response so Cloud Run does not throttle
 * CPU before enqueue completes. Trip.status stays `ready` on failure.
 */
export async function startRefineWorker(payload: RefineAgentPayload): Promise<void> {
  const url = `${env.AGENT_SERVICE_URL.replace(/\/+$/, '')}/agent/refine`;
  console.log(`[RefineWorker] tripId=${payload.trip_id} → POST ${url}`);

  try {
    const result = await dispatchAgentTask('/agent/refine', payload);
    const detail = result.taskName ?? result.status ?? 'ok';
    console.log(`[RefineWorker] tripId=${payload.trip_id} → accepted (${result.mode}: ${detail})`);
  } catch (err) {
    let message: string;
    if (err instanceof Error) {
      const cause = (err as Error & { cause?: { code?: string; message?: string } }).cause;
      const detail = cause?.code ?? cause?.message;
      message = detail ? `${err.message} (${detail}) → ${url}` : `${err.message} → ${url}`;
    } else {
      message = `Agent service unreachable → ${url}`;
    }
    console.error(`[RefineWorker] tripId=${payload.trip_id} → failed:`, message);
    await prisma.researchJob
      .update({
        where: { tripId: payload.trip_id },
        data: { status: 'failed', error: message, message },
      })
      .catch((dbErr) => {
        console.error(`[RefineWorker] tripId=${payload.trip_id} → also failed to mark job:`, dbErr);
      });
  }
}
