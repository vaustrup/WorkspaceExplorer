import type { IPyhfPatchset, IWorkspace } from 'src/interfaces';
import { backend_json, post_json } from 'src/core/backend';
import { LoadError } from 'src/core/errors';

export { LoadError };


export async function fetch_json(url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new LoadError('it could not be downloaded');
  }
  if (!response.ok) {
    throw new LoadError(
      `the server answered with status ${response.status} ${response.statusText}`,
      response.status
    );
  }
  try {
    return await response.json();
  } catch {
    throw new LoadError('the downloaded file is not valid JSON');
  }
}


export async function read_json_file(
  file: File
): Promise<{ data: unknown; text: string }> {
  const text = await file.text();
  try {
    return { data: JSON.parse(text), text };
  } catch {
    throw new LoadError('the file is not valid JSON');
  }
}

export function looks_like_pyhf(data: unknown): boolean {
  if (typeof data !== 'object' || data === null) {
    return false;
  }
  const d = data as Record<string, unknown>;
  return ['channels', 'observations', 'measurements'].every((k) =>
    Array.isArray(d[k])
  );
}

export async function patch_pyhf(
  workspace_text: string,
  patchset: IPyhfPatchset
): Promise<unknown> {
  try {
    const answer = await backend_json(
      '/patch',
      post_json({ workspace_json: workspace_text, patchset })
    );
    return answer.workspace;
  } catch (error) {
    if (error instanceof LoadError && error.status === undefined) {
      throw new LoadError(
        'patches are applied by the backend, which could not be reached'
      );
    }
    throw error;
  }
}


export function looks_like_patchset(data: unknown): data is IPyhfPatchset {
  if (typeof data !== 'object' || data === null) {
    return false;
  }
  const d = data as Record<string, unknown>;
  return Array.isArray(d.patches) && typeof d.metadata === 'object';
}


function looks_like_hs3(data: unknown): boolean {
  const d = data as Record<string, unknown>;
  return Array.isArray(d.distributions) && typeof d.metadata === 'object';
}

// checks the parts of a pyhf workspace that the app reads
export function validate_workspace(data: unknown): IWorkspace {
  if (typeof data !== 'object' || data === null) {
    throw new LoadError('it is not a pyhf workspace');
  }
  if (looks_like_hs3(data)) {
    throw new LoadError(
      'it is an HS3 workspace; only pyhf workspaces are supported so far'
    );
  }
  if (!looks_like_pyhf(data)) {
    if (Array.isArray((data as Record<string, unknown>).channels)) {
      throw new LoadError('incomplete workspace');
    }
    throw new LoadError(
      'it is not a pyhf workspace (it needs "channels", "observations" and "measurements")'
    );
  }
  const workspace = data as IWorkspace;
  if (workspace.measurements.length === 0) {
    throw new LoadError('it has no measurement');
  }
  for (const channel of workspace.channels) {
    if (typeof channel?.name !== 'string' || !Array.isArray(channel.samples)) {
      throw new LoadError('a channel has no name or no samples');
    }
    if (channel.samples.length === 0) {
      throw new LoadError(`channel "${channel.name}" has no samples`);
    }
    for (const sample of channel.samples) {
      if (!Array.isArray(sample?.data) || !Array.isArray(sample.modifiers)) {
        throw new LoadError(
          `a sample in channel "${channel.name}" has no data or no modifiers`
        );
      }
    }
  }
  return workspace;
}


export function describe_load_error(error: unknown): string {
  if (error instanceof LoadError) {
    return error.message;
  }
  return 'an unexpected error occurred (see the browser console for details)';
}
