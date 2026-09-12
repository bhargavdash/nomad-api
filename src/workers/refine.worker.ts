import { env } from '../env.js';
import { prisma } from '../db/client.js';
import type { RefineAgentPayload } from '../services/refine.service.js';

/**
 * Fire-and-forget POST to nomad-agent /agent/refine.
 *
 * Mirrors research.worker.ts: 202 from the agent, job marked failed on
 * transport/non-2xx. Trip.status is left as `ready` so the itinerary stays up.
 */
export async function startRefineWorker(payload: RefineAgentPayload): Promise<void> {
  const url = `${env.AGENT_SERVICE_URL}/agent/refine`;
  console.log(`[RefineWorker] tripId=${payload.trip_id} → POST ${url}`);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.INTERNAL_AGENT_SECRET}`,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Agent ${res.status}: ${body.slice(0, 200)}`);
    }

    console.log(`[RefineWorker] tripId=${payload.trip_id} → ${res.status} accepted`);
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
