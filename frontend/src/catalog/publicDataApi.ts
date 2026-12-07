interface PublicTableRequest {
  url: string;
  key: string;
  table: string;
  columns: string;
  order?: string;
  pageSize?: number;
  request?: typeof fetch;
}

// Anonymous reads only: never forward a browser/admin session into public SSR.
export async function readPublicTable<T>({
  url, key, table, columns, order = "id.asc", pageSize = 100,
  request = fetch,
}: PublicTableRequest): Promise<T[]> {
  if (!url || !key || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new Error("Invalid public Data API configuration");
  }
  const rows: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const endpoint = new URL(`/rest/v1/${table}`, url);
    endpoint.search = new URLSearchParams({
      select: columns, order, limit: String(pageSize), offset: String(offset),
    }).toString();
    const response = await request(endpoint, {
      headers: { apikey: key, Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Public Data API request failed (${response.status})`);
    const page: unknown = await response.json();
    if (!Array.isArray(page)) throw new Error("Invalid public Data API response");
    rows.push(...page as T[]);
    if (page.length < pageSize) return rows;
  }
}
