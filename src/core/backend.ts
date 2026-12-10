import { LoadError } from 'src/core/errors';


export async function backend_json(
  path: string,
  init?: RequestInit
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(import.meta.env.BACKEND_URL + '/api/v1' + path, init);
  } catch {
    throw new LoadError('the backend could not be reached');
  }
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new LoadError(
      typeof answer.error === 'string'
        ? answer.error
        : `the backend answered with status ${response.status}`,
      response.status
    );
  }
  return answer;
}

export function post_json(body: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}
