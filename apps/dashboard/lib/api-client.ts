export type ApiResponse<T> = {
  success: boolean
  data?: T
  message?: string
  errors?: Record<string, string[]>
  error?: { message?: string }
}
export type ApiPage<T> = { data: T[]; has_more: boolean; next_cursor: string | null }

export async function requestApi<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: { ...(init?.body ? { 'content-type': 'application/json' } : {}), ...init?.headers },
    cache: 'no-store',
  })
  const payload = await response.json().catch(() => null) as ApiResponse<T> | null
  if (!response.ok || !payload?.success) {
    if (response.status === 401 && typeof window !== 'undefined') window.location.assign('/')
    throw new Error(payload?.message ?? payload?.error?.message ?? 'The request could not be completed. Please try again.')
  }
  return payload.data as T
}

// Read a cursor-paginated API response while preserving its page metadata.
export async function requestApiPage<T>(url: string): Promise<ApiPage<T>> {
  const response = await fetch(url, { credentials: "same-origin", cache: "no-store" });
  const payload = await response.json().catch(() => null) as ApiResponse<T[]> & Partial<ApiPage<T>> | null;
  if (!response.ok || !payload?.success) {
    if (response.status === 401 && typeof window !== "undefined") window.location.assign("/");
    throw new Error(payload?.message ?? payload?.error?.message ?? "The request could not be completed. Please try again.");
  }
  return { data: payload.data ?? [], has_more: payload.has_more ?? false, next_cursor: payload.next_cursor ?? null };
}

export function formatDate(value?: string | null) {
  if (!value) return 'Never'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}
