import type { ApiErrorDetail, ApiErrorPayload } from '../types/api';

const TOKEN_STORAGE_KEY = 'event_booking_token';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];

  constructor(status: number, code: string, message: string, details?: ApiErrorDetail[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getStoredToken(): string | null {
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getErrorMessage(error: unknown, fallback = 'Something went wrong'): string {
  if (error instanceof ApiError) {
    if (error.details && error.details.length > 0) {
      return error.details.map((d) => d.message).join('. ');
    }
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return fallback;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  token?: string | null;
}

export function resolveApiBaseUrl(env: {
  VITE_API_URL?: string | undefined;
  VITE_API_BASE_URL?: string | undefined;
}): string | undefined {
  const primary = env.VITE_API_URL?.trim();
  if (primary) {
    return primary;
  }
  const fallback = env.VITE_API_BASE_URL?.trim();
  return fallback || undefined;
}

export function buildApiUrl(path: string, baseUrl?: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  let normalizedBase = baseUrl?.trim().replace(/\/+$/, '');
  if (!normalizedBase) {
    return path;
  }
  if (normalizedBase.endsWith('/api') && normalizedPath.startsWith('/api/')) {
    normalizedBase = normalizedBase.slice(0, -'/api'.length);
  }
  return `${normalizedBase}${normalizedPath}`;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const token = options.token !== undefined ? options.token : getStoredToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(buildApiUrl(path, resolveApiBaseUrl(import.meta.env)), {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errorPayload = parsed as Partial<ApiErrorPayload> | null;
    const code = errorPayload?.error?.code ?? 'REQUEST_FAILED';
    const message = errorPayload?.error?.message ?? `Request failed with status ${response.status}`;
    const details = errorPayload?.error?.details;
    throw new ApiError(response.status, code, message, details);
  }

  return parsed as T;
}
