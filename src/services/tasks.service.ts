import { CloudTasksClient, protos } from '@google-cloud/tasks';
import { env } from '../env.js';

let tasksClient: CloudTasksClient | null = null;

function getTasksClient(): CloudTasksClient {
  if (!tasksClient) {
    tasksClient = new CloudTasksClient();
  }
  return tasksClient;
}

export function isCloudTasksEnabled(): boolean {
  return Boolean(env.CLOUD_TASKS_PROJECT && env.CLOUD_TASKS_QUEUE);
}

export type DispatchResult = {
  mode: 'cloud-tasks' | 'direct';
  status?: number;
  taskName?: string;
};

/**
 * Dispatch an internal job to nomad-agent.
 *
 * - Production (Cloud Run): when CLOUD_TASKS_PROJECT and CLOUD_TASKS_QUEUE are
 *   set, enqueues an HTTP POST task in Cloud Tasks and awaits enqueue
 *   confirmation before returning the API response. Cloud Tasks sends the
 *   shared secret in `X-Internal-Secret` so it never collides with the
 *   `Authorization: Bearer <OIDC>` header used by private Cloud Run IAM.
 * - Local dev: when Cloud Tasks is unset, sends a direct HTTP POST to
 *   AGENT_SERVICE_URL with `X-Internal-Secret`.
 */
export async function dispatchAgentTask(
  path: string,
  payload: unknown,
  opts?: { dispatchDeadlineSeconds?: number },
): Promise<DispatchResult> {
  const baseUrl = env.AGENT_SERVICE_URL.replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${baseUrl}${normalizedPath}`;

  if (isCloudTasksEnabled()) {
    const client = getTasksClient();
    const parent = client.queuePath(
      env.CLOUD_TASKS_PROJECT!,
      env.CLOUD_TASKS_LOCATION,
      env.CLOUD_TASKS_QUEUE!,
    );

    const httpRequest: protos.google.cloud.tasks.v2.IHttpRequest = {
      httpMethod: 'POST',
      url,
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Secret': env.INTERNAL_AGENT_SECRET,
      },
      body: Buffer.from(JSON.stringify(payload)).toString('base64'),
    };

    if (env.CLOUD_TASKS_SERVICE_ACCOUNT_EMAIL) {
      httpRequest.oidcToken = {
        serviceAccountEmail: env.CLOUD_TASKS_SERVICE_ACCOUNT_EMAIL,
        audience: baseUrl,
      };
    }

    const [task] = await client.createTask({
      parent,
      task: {
        httpRequest,
        dispatchDeadline: {
          seconds: opts?.dispatchDeadlineSeconds ?? 300,
        },
      },
    });

    return {
      mode: 'cloud-tasks',
      taskName: task.name ?? undefined,
    };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Internal-Secret': env.INTERNAL_AGENT_SECRET,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Agent ${res.status}: ${body.slice(0, 200)}`);
  }

  return { mode: 'direct', status: res.status };
}
