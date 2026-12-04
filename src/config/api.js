export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
export const API = API_BASE.endsWith('/api') ? API_BASE : `${API_BASE}/api`;

/**
 * Fetch helper for paths relative to API_BASE (e.g. '/api/public/...').
 */
export async function publicApi(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData
        ? {}
        : { 'Content-Type': 'application/json' }),
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || data.message || 'Something went wrong');
  }

  return data;
}

/**
 * Authenticated fetch helper for paths relative to API (e.g. '/admin/bookings').
 */
export async function apiRequest(path, token, options = {}) {
  const isFormData = options.body instanceof FormData;
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      ...(!isFormData && options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error || data.message || `Request failed (${response.status})`
    );
  }

  return data;
}
