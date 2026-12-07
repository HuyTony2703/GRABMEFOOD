export async function privateRequest<T = unknown>(path: string, token: string,
  current: () => boolean, options: RequestInit = {}, request: typeof fetch = fetch): Promise<T | null> {
  if (!current()) throw new Error("session_changed");
  const response = await request(path, {
    ...options, cache: "no-store", credentials: "omit",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    signal: options.signal ?? AbortSignal.timeout(15000),
  });
  if (!current()) throw new Error("session_changed");
  if (!response.ok) throw new Error(response.status === 401 ? "access_denied"
    : response.status === 403 ? "forbidden" : response.status === 404 ? "not_found" : response.status === 409 ? "already_saved"
    : response.status === 400 ? "invalid_request" : "upstream_unavailable");
  const data = response.status === 204 ? null : await response.json();
  if (!current()) throw new Error("session_changed");
  return data;
}
