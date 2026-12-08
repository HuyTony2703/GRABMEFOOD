import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { App } from "./App";
import { resolveCatalogPage, catalogRoute, type CatalogRecord, type PublicArticle,
  type PublicSelection, type PublicSelectionItem } from "./catalog/catalogPage";
import { readPublicTable } from "./catalog/publicDataApi";
import { adaptPublicCatalog, type PublicCatalogTables } from "./catalog/publicCatalog";
import { publicMetadata } from "./catalog/publicMetadata";

export async function load(pathname: string, search: string,
  config?: { url: string; key: string; request?: typeof fetch; siteOrigin?: string }) {
  const finish = (records: CatalogRecord[] | null, articles: PublicArticle[] = [],
    selections: PublicSelection[] = [], items: PublicSelectionItem[] = [],
    areas: PublicCatalogTables["areas"] = []) =>
    render(pathname, search, records, articles, selections, items, areas, config?.siteOrigin, config?.url);
  const {path, id} = catalogRoute(pathname, search);
  const editorial = path === "/bai-viet" || /^\/bai-viet\/[a-z0-9-]+$/.test(path);
  const selection = path === "/tuyen-chon" || /^\/tuyen-chon\/[a-z0-9-]+$/.test(path);
  const catalogIndex = path === "/quan" || path === "/mon-an";
  if (path !== "/" && !id && !editorial && !selection && !catalogIndex) return finish([]);
  try {
    if (!config) throw new Error("Missing public Data API configuration");
    if (editorial) {
      const articles = await readPublicTable<PublicArticle>({ ...config, table: "articles",
        columns: "id,slug,title_vi,title_en,body_vi,body_en,image_key" });
      return finish([], articles);
    }
    const read = <K extends keyof PublicCatalogTables>(
      table: string, columns: string, order = "id.asc",
    ) => readPublicTable<PublicCatalogTables[K][number]>({ ...config, table, columns, order });
    const [restaurants, dishes, areas, restaurantAreas, articles, featuredSelections] = await Promise.all([
      read<"restaurants">("restaurants", "id,name_vi,name_en,description_vi,description_en,address,map_url,latitude,longitude,image_key"),
      read<"dishes">("dishes", "id,restaurant_id,name_vi,name_en,description_vi,description_en,price_vnd,image_key"),
      read<"areas">("areas", "id,name_vi,name_en"),
      read<"restaurantAreas">("restaurant_areas", "restaurant_id,area_id", "restaurant_id.asc,area_id.asc"),
      path === "/" ? readPublicTable<PublicArticle>({ ...config, table: "articles",
        columns: "id,slug,title_vi,title_en,body_vi,body_en,image_key" }).catch(() => []) : [],
      path === "/" ? readPublicTable<PublicSelection>({ ...config, table: "editorial_selections",
        columns: "id,slug,title_vi,title_en,description_vi,description_en,image_key",
        order: "sort_order.asc,id.asc" }).catch(() => []) : [],
    ]);
    const records = adaptPublicCatalog({ restaurants, dishes, areas, restaurantAreas });
    if (selection) {
      const [selections, items] = await Promise.all([
        readPublicTable<PublicSelection>({ ...config, table: "editorial_selections",
          columns: "id,slug,title_vi,title_en,description_vi,description_en,image_key" }),
        readPublicTable<PublicSelectionItem>({ ...config, table: "selection_items",
          columns: "selection_id,item_kind,item_id,position", order: "selection_id.asc,item_kind.asc,item_id.asc" }),
      ]);
      return finish(records, [], selections, items);
    }
    return finish(records, articles, featuredSelections, [], areas);
  } catch {
    return finish(null);
  }
}
export function render(pathname: string, search: string, records: CatalogRecord[] | null,
  articles: PublicArticle[] = [], selections: PublicSelection[] = [], items: PublicSelectionItem[] = [],
  areas: PublicCatalogTables["areas"] = [], siteOrigin?: string, storageOrigin?: string) {
  const page = resolveCatalogPage(pathname, search, records, articles, selections, items, areas, storageOrigin);
  const markup = renderToString(
    <StrictMode>
      <App page={page} />
    </StrictMode>,
  );
  const en = page.locale === "en";
  const title = page.kind === "private" && page.path === "/cai-dat" ? (en ? "Settings" : "Cài đặt")
    : page.kind === "terms" ? (en ? "Terms of Use" : "Điều khoản sử dụng")
    : page.kind === "selections" ? (en ? "Editorial selections" : "Danh sách tuyển chọn")
    : page.kind === "selection" ? page.selection.title
    : page.kind === "article" ? page.article.title
    : page.kind === "articles" ? (en ? "Food stories" : "Bài viết ẩm thực")
    : page.kind === "restaurants" ? (en ? "All restaurants" : "Tất cả quán ăn")
    : page.kind === "dishes" ? (en ? "All dishes" : "Tất cả món ăn")
    : page.kind === "restaurant" ? page.restaurant.name
    : page.kind === "dish" ? page.restaurant.dish.name
    : page.kind === "missing" ? (en ? "Page not found" : "Không tìm thấy trang")
    : page.kind === "unavailable" ? (en ? "Catalog unavailable" : "Không tải được dữ liệu")
    : (en ? "Explore restaurants" : "Khám phá quán ăn");
  const fallbackDescription = en ? "Demo food guide to University Village." : "Cẩm nang ẩm thực demo quanh Làng Đại học.";
  const description = (page.kind === "article" ? page.article.paragraphs.join(" ").slice(0, 180)
    : page.kind === "restaurant" ? page.restaurant.description
    : page.kind === "dish" ? page.restaurant.dish.description
    : "").trim() || fallbackDescription;
  const image = page.kind === "restaurant" ? page.restaurant.media
    : page.kind === "dish" ? page.restaurant.dish.media
    : page.kind === "article" ? page.article.media
    : page.kind === "selection" ? page.selection.media : undefined;
  const head = publicMetadata({ origin: siteOrigin, path: pathname, locale: page.locale, title, description, status: page.status, image })
    + (page.kind === "private" ? '<meta name="robots" content="noindex,nofollow">' : "");
  return { markup, head, status: page.status, locale: page.locale, page };
}
