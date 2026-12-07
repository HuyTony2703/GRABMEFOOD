export type CatalogKind = "restaurant" | "dish" | "article" | "editorial_selection";
export interface Field {
  key: string; vi: string; en: string; required?: boolean;
  multiline?: boolean; number?: boolean; nullable?: boolean;
}
const names: Field[] = [
  { key: "name_vi", vi: "Tên (VI)", en: "Name (VI)", required: true },
  { key: "name_en", vi: "Tên (EN)", en: "Name (EN)", required: true },
];
const titles: Field[] = [
  { key: "title_vi", vi: "Tiêu đề (VI)", en: "Title (VI)", required: true },
  { key: "title_en", vi: "Tiêu đề (EN)", en: "Title (EN)", required: true },
];
const descriptions: Field[] = [
  { key: "description_vi", vi: "Mô tả (VI)", en: "Description (VI)", multiline: true },
  { key: "description_en", vi: "Mô tả (EN)", en: "Description (EN)", multiline: true },
];
const slug: Field = { key: "slug", vi: "Mã đường dẫn", en: "URL key", required: true };
export const kindLabels: Record<CatalogKind, { vi: string; en: string }> = {
  restaurant: { vi: "Quán", en: "Restaurants" }, dish: { vi: "Món", en: "Dishes" },
  article: { vi: "Bài viết", en: "Articles" }, editorial_selection: { vi: "Tuyển chọn", en: "Selections" },
};
export function catalogFields(kind: CatalogKind): Field[] {
  switch (kind) {
    case "restaurant": return [slug, ...names,
      { key: "address", vi: "Địa chỉ", en: "Address", required: true }, ...descriptions,
      { key: "map_url", vi: "Link Google Maps", en: "Google Maps link", nullable: true },
      { key: "latitude", vi: "Vĩ độ", en: "Latitude", number: true, nullable: true },
      { key: "longitude", vi: "Kinh độ", en: "Longitude", number: true, nullable: true }];
    case "dish": return [
      { key: "restaurant_id", vi: "ID quán", en: "Restaurant ID", required: true }, ...names, ...descriptions,
      { key: "price_vnd", vi: "Giá minh họa (VND)", en: "Demo price (VND)", number: true, nullable: true }];
    case "article": return [slug, ...titles,
      { key: "body_vi", vi: "Nội dung (VI)", en: "Body (VI)", multiline: true },
      { key: "body_en", vi: "Nội dung (EN)", en: "Body (EN)", multiline: true }];
    case "editorial_selection": return [slug, ...titles, ...descriptions,
      { key: "sort_order", vi: "Thứ tự", en: "Sort order", number: true }];
  }
}
