import { describe, expect, it } from "vitest";
import { readPublicTable } from "./publicDataApi";

describe("public Data API reader", () => {
  it("reads every page with stable ordering and never sends an admin JWT", async () => {
    const requests: { url: URL; headers: Headers }[] = [];
    const request: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      requests.push({ url, headers: new Headers(init?.headers) });
      return Response.json(url.searchParams.get("offset") === "0"
        ? [{ id: "a" }, { id: "b" }] : [{ id: "c" }]);
    };
    const rows = await readPublicTable<{ id: string }>({
      url: "https://example.supabase.co", key: "publishable",
      table: "restaurants", columns: "id,is_public", pageSize: 2, request,
    });
    expect(rows.map(row => row.id)).toEqual(["a", "b", "c"]);
    expect(requests.map(r => r.url.searchParams.get("offset"))).toEqual(["0", "2"]);
    expect(requests.every(r => r.url.searchParams.get("order") === "id.asc")).toBe(true);
    expect(requests[0].headers.get("apikey")).toBe("publishable");
    expect(requests[0].headers.has("authorization")).toBe(false);
  });

  it("rejects an upstream failure instead of returning incomplete data", async () => {
    const request: typeof fetch = async () => new Response("private upstream text", { status: 503 });
    await expect(readPublicTable({
      url: "https://example.supabase.co", key: "publishable", table: "restaurants",
      columns: "id", request,
    })).rejects.toThrow("Public Data API request failed (503)");
  });

  it("rejects non-array responses instead of treating errors as empty results", async () => {
    const request: typeof fetch = async () => Response.json({ message: "error" });
    await expect(readPublicTable({
      url: "https://example.supabase.co", key: "publishable", table: "restaurants",
      columns: "id", request,
    })).rejects.toThrow("Invalid public Data API response");
  });
});
