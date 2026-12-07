export type Locale = "vi" | "en";
import { safeGoogleMapsLink, publicMapEmbed } from "./publicMap";
import { publicMedia } from "./publicMedia";
type Text = Record<Locale, string>;
export interface PublicArticle {
  id: string; slug: string; title_vi: string; title_en: string; body_vi: string; body_en: string;
  image_key?: string | null;
}
export interface PublicSelection {
  id: string; slug: string; title_vi: string; title_en: string;
  description_vi: string; description_en: string;
  image_key?: string | null;
}
export interface PublicSelectionItem {
  selection_id: string; item_kind: string; item_id: string; position: number;
}
export interface CatalogRecord {
  id: string; name: string; area: Text; address?: Text | null; description: Text;
  localizedName?: Text;
  areaIds?: string[];
  mapUrl?: string | null;
  latitude?: number | null; longitude?: number | null; imageKey?: string | null;
  dishes?: { id: string; name: Text; description: Text; price: number | null; imageKey?: string | null }[];
  dish?: { id: string; name: Text; description: Text; price: number };
}
export function catalogHref(path: string, locale: Locale, search = "") {
  const params = new URLSearchParams(search);
  params.delete("lang");
  if (locale === "en") params.set("lang", "en");
  return path + (params.size ? `?${params}` : "");
}
export function catalogRoute(pathname: string, search: string) {
  const locale: Locale = new URLSearchParams(search).get("lang") === "en" ? "en" : "vi";
  const path = pathname.replace(/\/$/, "") || "/";
  const match = /^\/quan\/([a-z0-9-]+)(?:\/mon\/([a-z0-9-]+))?$/.exec(path);
  return { locale, path, id: match?.[1], dishId: match?.[2] };
}
export function resolveCatalogPage(pathname: string, search: string, records: CatalogRecord[] | null,
  articles: PublicArticle[] = [], selections: PublicSelection[] = [], selectionItems: PublicSelectionItem[] = [],
  publicAreas: { id: string; name_vi: string; name_en: string }[] = [], storageOrigin?: string) {
  const { locale, path, id, dishId } = catalogRoute(pathname, search);
  if (["/tai-khoan", "/tai-khoan/callback", "/tai-khoan/khoi-phuc", "/bo-suu-tap", "/random", "/thong-bao", "/quan-tri"].includes(path)) {
    const original = new URLSearchParams(search);
    const safe = new URLSearchParams({ lang: locale });
    const returnTo = original.get("returnTo");
    if (returnTo) safe.set("returnTo", returnTo);
    if (original.has("error")) safe.set("error", "callback_failed");
    return { kind: "private", locale, path, search: `?${safe}`, status: 200 } as const;
  }
  if (!records) return { kind: "unavailable", locale, path, status: 503 } as const;
  if (path === "/bai-viet") return { kind: "articles", locale, path, status: 200,
    articles: articles.map(a => ({ title: locale === "en" ? a.title_en : a.title_vi,
      href: catalogHref(`/bai-viet/${a.slug}`, locale) })) } as const;
  if (path === "/tuyen-chon") return { kind: "selections", locale, path, status: 200,
    selections: selections.map(s => ({ title: locale === "en" ? s.title_en : s.title_vi,
      href: catalogHref(`/tuyen-chon/${s.slug}`, locale) })) } as const;
  const articleSlug = /^\/bai-viet\/([a-z0-9-]+)$/.exec(path)?.[1];
  const article = articles.find(a => a.slug === articleSlug);
  if (article) return { kind: "article", locale, path, status: 200,
    article: { title: locale === "en" ? article.title_en : article.title_vi,
      media: publicMedia(article.image_key, locale, storageOrigin),
      paragraphs: (locale === "en" ? article.body_en : article.body_vi).split(/\n+/) } } as const;
  const catalog = records.map(r => {
    const dishes = (r.dishes ?? (r.dish ? [r.dish] : [])).map(d => ({
      id: d.id, name: d.name[locale], description: d.description[locale],
      href: catalogHref(`/quan/${r.id}/mon/${d.id}`, locale),
      media: publicMedia("imageKey" in d ? d.imageKey as string | null | undefined : undefined, locale, storageOrigin),
      price: d.price === null ? "" : new Intl.NumberFormat(locale === "en" ? "en-VN" : "vi-VN",
        { style: "currency", currency: "VND" }).format(d.price),
    }));
    return {
      id: r.id, name: r.localizedName?.[locale] ?? r.name, area: r.area[locale],
      areaIds: r.areaIds ?? [], address: r.address?.[locale], description: r.description[locale],
      mapUrl: safeGoogleMapsLink(r.mapUrl),
      mapEmbed: publicMapEmbed(r.mapUrl, r.latitude, r.longitude),
      media: publicMedia(r.imageKey, locale, storageOrigin),
      href: catalogHref(`/quan/${r.id}`, locale), dishes,
    };
  });
  const selectionSlug = /^\/tuyen-chon\/([a-z0-9-]+)$/.exec(path)?.[1];
  const selected = selections.find(s => s.slug === selectionSlug);
  if (selected) {
    const items = selectionItems.filter(i => i.selection_id === selected.id)
      .sort((a, b) => a.position - b.position).flatMap(i => {
        const target = i.item_kind === "restaurant" ? catalog.find(r => r.id === i.item_id)
          : i.item_kind === "dish" ? catalog.flatMap(r => r.dishes).find(d => d.id === i.item_id) : undefined;
        return target ? [{ id: `${i.item_kind}-${i.item_id}`, title: target.name,
          description: target.description, href: target.href }] : [];
      });
    return { kind: "selection", locale, path, status: 200, selection: {
      media: publicMedia(selected.image_key, locale, storageOrigin),
      title: locale === "en" ? selected.title_en : selected.title_vi,
      introduction: locale === "en" ? selected.description_en : selected.description_vi, items,
    } } as const;
  }
  if (path === "/") {
    const params = new URLSearchParams(search);
    const q = (params.get("q") ?? "").trim().slice(0, 200).toLocaleLowerCase(locale);
    const area = params.get("area");
    const filtered = catalog.filter(r => (!area || r.areaIds.includes(area))
      && (!q || r.name.toLocaleLowerCase(locale).includes(q)
        || r.dishes.some(d => d.name.toLocaleLowerCase(locale).includes(q))));
    return { kind: "discovery", locale, path, search, catalog: filtered, status: 200,
      articles: articles.slice(0, 3).map(a => ({
        title: locale === "en" ? a.title_en : a.title_vi,
        href: catalogHref(`/bai-viet/${a.slug}`, locale),
        media: publicMedia(a.image_key, locale, storageOrigin),
      })),
      filters: { query: params.get("q")?.slice(0, 200) ?? "", area: area ?? "",
        areas: publicAreas.map(a => ({ id: a.id, name: locale === "en" ? a.name_en : a.name_vi })) } } as const;
  }
  const restaurant = catalog.find(r => r.id === id);
  if (restaurant && !dishId) return { kind: "restaurant", locale, path, restaurant, status: 200 } as const;
  const dish = restaurant?.dishes.find(d => d.id === dishId);
  if (restaurant && dish) return { kind: "dish", locale, path, restaurant: { ...restaurant, dish }, status: 200 } as const;
  return { kind: "missing", locale, path: "/", status: 404 } as const;
}
