import type { CatalogKind } from "./catalogFields";
export interface CatalogOperation {
  id: string; kind: CatalogKind; targetId: string; action: "publish" | "delete";
  status: "pending" | "partial" | "complete" | "cancelled"; completedAt: string | null; assetKey: string | null;
}
export function catalogReceipt(value: unknown, id: string,
  expected: { kind?: CatalogKind; targetId?: string; action?: "publish" | "delete" } = {}): CatalogOperation {
  if (!value || typeof value !== "object") throw new Error("unconfirmed");
  const r = value as CatalogOperation;
  if (r.id !== id || typeof r.targetId !== "string"
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r.targetId)
    || !["restaurant", "dish", "article", "editorial_selection"].includes(r.kind)
    || !["publish", "delete"].includes(r.action) || !["pending", "partial", "complete", "cancelled"].includes(r.status)
    || (expected.kind !== undefined && r.kind !== expected.kind)
    || (expected.targetId !== undefined && r.targetId !== expected.targetId)
    || (expected.action !== undefined && r.action !== expected.action)
    || (r.status === "complete" ? typeof r.completedAt !== "string" || !Number.isFinite(Date.parse(r.completedAt)) : r.completedAt !== null)
    || (r.action === "publish" && r.status === "complete"
      && (typeof r.assetKey !== "string" || !/^catalog\/[0-9a-f-]{36}\.(png|jpg)$/.test(r.assetKey))))
    throw new Error("unconfirmed");
  return r;
}
