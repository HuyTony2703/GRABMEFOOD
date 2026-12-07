import { useEffect, useRef, useState } from "react";
import type { AccountState } from "../account/AccountProvider";
import type { Locale } from "../catalog/catalogPage";
type Row = Record<string, unknown>;
export function CatalogRelations({ request, kind, id, locale }: {
  request: AccountState["request"]; kind: "restaurant" | "editorial_selection"; id: string; locale: Locale;
}) {
  const t = (vi: string, en: string) => locale === "en" ? en : vi;
  const [options, setOptions] = useState<Row[]>([]), [links, setLinks] = useState<Row[]>([]);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(false), [error, setError] = useState("");
  const [selected, setSelected] = useState(""), [itemKind, setItemKind] = useState("restaurant"), [position, setPosition] = useState("0");
  const [positions, setPositions] = useState<Record<string, string>>({});
  const live = useRef(true), running = useRef(false), generation = useRef(0);
  const base = `/api/admin/catalog/${kind}/${id}/${kind === "restaurant" ? "areas" : "items"}`;
  const name = (row: Row) => String(row[locale === "en" ? "name_en" : "name_vi"] ?? row.id ?? row.item_id);
  function rows(value: unknown): Row[] {
    if (!Array.isArray(value) || !value.every(r => r && typeof r === "object")) throw new Error("unconfirmed");
    return value;
  }
  async function load() {
    const epoch = ++generation.current;
    setPhase("loading"); setError("");
    try {
      const [rawLinks, ...rawOptions] = await Promise.all([request(base),
        ...(kind === "restaurant" ? [request("/api/admin/catalog/areas")]
          : [request("/api/admin/catalog/restaurant"), request("/api/admin/catalog/dish")])]);
      const members = rows(rawLinks);
      const choices: Row[] = kind === "restaurant" ? rows(rawOptions[0]) : [
        ...rows(rawOptions[0]).map(r => ({ ...r, item_kind: "restaurant" })),
        ...rows(rawOptions[1]).map(r => ({ ...r, item_kind: "dish" })),
      ];
      if (!live.current || epoch !== generation.current) return false;
      setLinks(members); setOptions(choices); setPositions({});
      setSelected(String(choices.find(r => kind === "restaurant" || r.item_kind === itemKind)?.id ?? ""));
      setPhase("ready"); setUncertain(false);
      return true;
    } catch {
      if (live.current && epoch === generation.current) {
        setPhase("error"); setError(t("Chưa tải được quan hệ đã xác minh. Hãy tải lại.", "Relations not confirmed. Reload to retry."));
      }
      return false;
    }
  }
  useEffect(() => { live.current = true; void load(); return () => { live.current = false; generation.current++; }; },
    [request, base]);
  async function write(path: string, method: string, body?: Row, expected?: Row) {
    if (running.current || uncertain) return;
    running.current = true; setBusy(true); setError("");
    try {
      const result = await request(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
      if (method === "DELETE" ? result !== null : !Array.isArray(result) || result.length !== 1
        || !expected || !Object.entries(expected).every(([key, value]) => result[0]?.[key] === value))
        throw new Error("unconfirmed");
      if (live.current && !(await load())) throw new Error("unconfirmed");
    } catch {
      if (live.current) { setUncertain(true); setError(t("Chưa xác nhận thay đổi. Tải lại quan hệ trước khi thử thao tác khác.",
        "Relation change not confirmed. Reload relations before another change.")); }
    } finally { running.current = false; if (live.current) setBusy(false); }
  }
  function integer(value: string) {
    const n = Number(value);
    if (!value.trim() || !Number.isInteger(n) || n < -2147483648 || n > 2147483647) throw new Error("invalid");
    return n;
  }
  const blocked = busy || uncertain || phase !== "ready";
  const available = kind === "restaurant" ? options : options.filter(r => r.item_kind === itemKind);
  return <section aria-label={t("Quan hệ Catalog", "Catalog relations")}>
    <h2>{kind === "restaurant" ? t("Khu vực của quán", "Restaurant areas") : t("Nội dung tuyển chọn", "Selection membership")}</h2>
    <button disabled={busy || phase === "loading"} onClick={() => void load()}>{t("Tải lại quan hệ", "Reload relations")}</button>
    {error && <p role="alert">{error}</p>}
    {phase === "loading" && <p role="status">{t("Đang tải quan hệ…", "Loading relations…")}</p>}
    {phase === "ready" && <>
      <form className="account-form" onSubmit={e => {
        e.preventDefault();
        if (!selected || blocked) return;
        try {
          if (kind === "restaurant") void write(base, "POST", { areaId: selected }, { restaurant_id: id, area_id: selected });
          else { const n = integer(position); void write(base, "POST", { itemKind, itemId: selected, position: n },
            { selection_id: id, item_kind: itemKind, item_id: selected, position: n }); }
        } catch { setError(t("Thứ tự phải là số nguyên hợp lệ.", "Position must be a valid integer.")); }
      }}>
        {kind === "editorial_selection" && <label>{t("Loại mục", "Item type")}
          <select value={itemKind} disabled={blocked} onChange={e => {
            setItemKind(e.target.value); setSelected(String(options.find(r => r.item_kind === e.target.value)?.id ?? ""));
          }}><option value="restaurant">{t("Quán", "Restaurant")}</option><option value="dish">{t("Món", "Dish")}</option></select>
        </label>}
        <label>{kind === "restaurant" ? t("Khu vực", "Area") : t("Nội dung", "Content")}
          <select value={selected} disabled={blocked} onChange={e => setSelected(e.target.value)}>
            {!available.length && <option value="">{t("Chưa có lựa chọn", "No choices available")}</option>}
            {available.map(r => <option key={String(r.id)} value={String(r.id)}>{name(r)}</option>)}
          </select>
        </label>
        {kind === "editorial_selection" && <label>{t("Thứ tự mục mới", "New item position")}
          <input type="number" step="1" value={position} disabled={blocked} onChange={e => setPosition(e.target.value)} /></label>}
        <button disabled={blocked || !selected}>{kind === "restaurant" ? t("Gắn khu vực", "Link area") : t("Thêm mục tuyển chọn", "Add selection item")}</button>
      </form>
      {!links.length && <p>{t("Chưa có liên kết.", "No memberships yet.")}</p>}
      <ul className="admin-list">{links.map(link => {
        const itemId = String(kind === "restaurant" ? link.area_id : link.item_id);
        const memberKind = String(link.item_kind ?? "restaurant");
        const choice = options.find(r => r.id === itemId && (kind === "restaurant" || r.item_kind === memberKind));
        const label = choice ? name(choice) : itemId;
        const path = kind === "restaurant" ? `${base}/${itemId}` : `${base}/${memberKind}/${itemId}`;
        return <li key={`${memberKind}/${itemId}`}><strong>{label}</strong><div className="admin-actions">
          {kind === "editorial_selection" && <form onSubmit={e => {
            e.preventDefault();
            try { const n = integer(positions[itemId] ?? String(link.position ?? 0));
              void write(path, "PATCH", { position: n }, { selection_id: id, item_kind: memberKind, item_id: itemId, position: n });
            } catch { setError(t("Thứ tự phải là số nguyên hợp lệ.", "Position must be a valid integer.")); }
          }}>
            <label>{t("Thứ tự của ", "Position for ")}{label}
              <input type="number" step="1" value={positions[itemId] ?? String(link.position ?? 0)} disabled={blocked}
                onChange={e => setPositions(p => ({ ...p, [itemId]: e.target.value }))} />
            </label>
            <button disabled={blocked}>{t("Lưu thứ tự của ", "Save position for ")}{label}</button>
          </form>}
          <button disabled={blocked} onClick={() => void write(path, "DELETE")}>
            {kind === "restaurant" ? t("Bỏ gắn ", "Unlink ") : t("Gỡ mục ", "Remove item ")}{label}</button>
        </div></li>;
      })}</ul>
    </>}
  </section>;
}
