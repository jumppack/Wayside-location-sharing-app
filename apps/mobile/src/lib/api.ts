import { apiErrorSchema } from '@wayside/shared';
import { API_URL } from './config';

/** An error from the API, or a network failure (`code: 'NETWORK'`). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }

  /** Field-level messages from VALIDATION_FAILED, keyed by field path. */
  get fieldErrors(): Record<string, string> {
    const fields = (this.details as { fields?: { path: string; message: string }[] } | undefined)?.fields ?? [];
    return Object.fromEntries(fields.map((f) => [f.path, f.message]));
  }
}

type AuthHooks = {
  /** The current access token, if signed in. */
  getAccessToken: () => string | null;
  /** Refreshes the session once and returns the new access token, or null if signed out. */
  refresh: () => Promise<string | null>;
};

let hooks: AuthHooks = { getAccessToken: () => null, refresh: async () => null };

/** Called by AuthProvider so authenticated requests can attach and renew tokens. */
export function configureApiAuth(h: AuthHooks) {
  hooks = h;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  /** Attach the access token, and refresh it once on a 401. */
  auth?: boolean;
}

export async function apiRequest<T>(path: string, { method = 'GET', body, auth = false }: RequestOptions = {}): Promise<T> {
  const send = (token: string | null) =>
    fetch(`${API_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(auth && token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  let res: Response;
  try {
    res = await send(auth ? hooks.getAccessToken() : null);
    if (auth && res.status === 401) {
      const fresh = await hooks.refresh();
      if (fresh) res = await send(fresh);
    }
  } catch {
    throw new ApiError(0, 'NETWORK', "Can't reach Wayside right now. Check your connection and try again.");
  }

  if (res.status === 204) return undefined as T;
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const parsed = apiErrorSchema.safeParse(json);
    if (parsed.success) {
      const { code, message, details } = parsed.data.error;
      throw new ApiError(res.status, code, message, details);
    }
    throw new ApiError(res.status, 'HTTP_ERROR', 'Something went wrong. Try again.');
  }
  return json as T;
}
