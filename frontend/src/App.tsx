import { CatalogDiscovery } from "./catalog/CatalogDiscovery";
import { DishDetail, RestaurantDetail } from "./catalog/CatalogDetails";
import { SaveButton } from "./account/SaveButton";
import { ArticleDetail, EditorialSelection } from "./catalog/EditorialContent";
import { catalogHref, type resolveCatalogPage } from "./catalog/catalogPage";
import { AccountPages } from "./account/AccountPages";
import { NotificationBell } from "./community/NotificationBell";
import { CommentsSection } from "./community/CommentsSection";
import { AdminPage } from "./admin/AdminPage";

export function App({ page }: {
  page: ReturnType<typeof resolveCatalogPage>;
}) {
  const { locale } = page;
  const en = locale === "en";
  const home = catalogHref("/", locale);
  return (
    <div className="site-shell">
      <header className="site-header">
        <a aria-label={en ? "GrabMeFood, home" : "GrabMeFood, trang chủ"} className="wordmark" href={home}>
          <span aria-hidden="true" className="wordmark__mark">
            G
          </span>
          <span>GrabMeFood</span>
        </a>
        <span className="site-header__descriptor">
          {en ? "A food guide to University Village" : "Cẩm nang quán ăn quanh Làng Đại học"}
        </span>
        <nav aria-label={en ? "Main navigation" : "Điều hướng chính"} className="site-nav">
          <a href={`${home}#explore`}>{en ? "Explore" : "Khám phá"}</a>
          <a href={catalogHref("/bai-viet", locale)}>{en ? "Story" : "Câu chuyện"}</a>
          <a href={catalogHref("/tuyen-chon", locale)}>{en ? "Selections" : "Tuyển chọn"}</a>
          <a href={catalogHref("/bo-suu-tap", locale)}>{en ? "Saved" : "Đã lưu"}</a>
          <a href={catalogHref("/tai-khoan", locale)}>{en ? "Account" : "Tài khoản"}</a>
          <NotificationBell locale={locale} />
          <a href={catalogHref(page.path, en ? "vi" : "en", page.kind === "discovery" ? page.search : "")} lang={en ? "vi" : "en"}>
            {en ? "Tiếng Việt" : "English"}
          </a>
        </nav>
      </header>
      {page.kind === "private" && (page.path === "/quan-tri" ? <AdminPage locale={locale} />
        : <AccountPages path={page.path} locale={locale} search={page.search} />)}
      {page.kind === "selection" && <EditorialSelection selection={page.selection} />}
      {page.kind === "selections" && <main className="catalog-detail">
        <h1>{en ? "Editorial selections" : "Danh sách tuyển chọn"}</h1>
        {page.selections.length ? <ul>{page.selections.map(s =>
          <li key={s.href}><a href={s.href}>{s.title}</a></li>)}</ul>
          : <p>{en ? "No public selections yet." : "Chưa có tuyển chọn công khai."}</p>}
      </main>}
      {page.kind === "article" && <ArticleDetail article={page.article} />}
      {page.kind === "articles" && <main className="catalog-detail">
        <h1>{en ? "Food stories" : "Bài viết ẩm thực"}</h1>
        {page.articles.length ? <ul>{page.articles.map(a =>
          <li key={a.href}><a href={a.href}>{a.title}</a></li>)}</ul>
          : <p>{en ? "No public stories yet." : "Chưa có bài viết công khai."}</p>}
      </main>}
       {page.kind === "discovery" && <CatalogDiscovery locale={locale} serverFilters={page.filters} articles={page.articles} restaurants={page.catalog.map(
         (restaurant) => ({ ...restaurant, dishes: restaurant.dishes.map(d => d.name) }),
      )} />}
      {page.kind === "restaurant" && <RestaurantDetail restaurant={{
         ...page.restaurant,
         map: page.restaurant.mapEmbed && page.restaurant.mapUrl ? {
           embedUrl: page.restaurant.mapEmbed, mapsUrl: page.restaurant.mapUrl,
           frameTitle: en ? `Map: ${page.restaurant.name}` : `Bản đồ: ${page.restaurant.name}`,
           heading: en ? "Reference location" : "Vị trí tham chiếu",
           linkLabel: en ? "View on Google Maps" : "Xem trên Google Maps",
           unavailableLabel: en ? "Map unavailable. Open Google Maps below." : "Không tải được bản đồ. Mở Google Maps bên dưới.",
           fallbackLabel: en ? "If the map is blank or blocked, use View on Google Maps." : "Nếu bản đồ trống hoặc bị chặn, chọn Xem trên Google Maps.",
         } : undefined,
         dishes: { heading: en ? "Dishes" : "Các món", items: page.restaurant.dishes },
       }} actions={<>
          <SaveButton locale={locale} kind="restaurant" targetId={page.restaurant.id} />
         {!page.restaurant.mapEmbed && <section aria-labelledby="location-heading" className="restaurant-detail__section">
           <h2 id="location-heading">{en ? "Location" : "Vị trí"}</h2>
           {page.restaurant.mapUrl
             ? <a href={page.restaurant.mapUrl} target="_blank" rel="noopener noreferrer">
                 {en ? "View on Google Maps" : "Xem trên Google Maps"}
               </a>
             : <p>{en ? "No verified map location" : "Chưa có vị trí bản đồ được xác minh"}</p>}
         </section>}
       </>} />}
      {page.kind === "restaurant" && <CommentsSection kind="restaurant" targetId={page.restaurant.id} locale={locale} />}
      {page.kind === "dish" && <DishDetail dish={{
        ...page.restaurant.dish,
        parentRestaurant: { name: page.restaurant.name, href: page.restaurant.href, label: en ? "Restaurant" : "Quán" },
        price: { formattedValue: page.restaurant.dish.price, demoLabel: en ? "Demo price" : "Giá minh họa" },
      }} actions={<SaveButton locale={locale} kind="dish" targetId={page.restaurant.dish.id} />} />}
      {page.kind === "dish" && <CommentsSection kind="dish" targetId={page.restaurant.dish.id} locale={locale} />}
      {page.kind === "unavailable" && <main className="catalog-detail">
        <h1>{en ? "Unable to load the catalog" : "Không tải được dữ liệu quán"}</h1>
        <a href={catalogHref(page.path, locale)}>{en ? "Try again" : "Thử lại"}</a>
      </main>}
      {page.kind === "missing" && <main className="catalog-detail">
        <h1>{en ? "Page not found" : "Không tìm thấy trang"}</h1>
        <a href={home}>{en ? "Back to discovery" : "Về trang khám phá"}</a>
      </main>}
      <footer className="site-footer">
         <span>{en ? "Demo · Reference names/locations may be real; descriptions, dishes and prices are illustrative." : "Demo · Tên/vị trí tham chiếu có thể là thật; mô tả, món và giá là minh họa."}</span>
        <span>GrabMeFood</span>
      </footer>
    </div>
  );
}
