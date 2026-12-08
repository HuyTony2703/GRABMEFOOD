import type { MouseEvent } from "react";
import { BrandLogo } from "./BrandLogo";
import { CatalogDiscovery, DishCardGrid, EditorialCardGrid, RestaurantCardGrid } from "./catalog/CatalogDiscovery";
import { DishDetail, RestaurantDetail, type EditorialReviewData } from "./catalog/CatalogDetails";
import { SaveButton } from "./account/SaveButton";
import { ArticleDetail, EditorialSelection, termsParagraphs } from "./catalog/EditorialContent";
import { catalogHref, type Locale, type resolveCatalogPage } from "./catalog/catalogPage";
import { AccountPages } from "./account/AccountPages";
import { AccountHeaderButton } from "./account/AccountHeaderButton";
import { useAccount } from "./account/AccountProvider";
import { NotificationBell } from "./community/NotificationBell";
import { CommentsSection } from "./community/CommentsSection";
import { AdminPage } from "./admin/AdminPage";
import { SiteIcon } from "./SiteIcon";

type CatalogPage = ReturnType<typeof resolveCatalogPage>;

const pageTitles: Record<string, [string, string]> = {
  "/quan": ["Tất cả quán ăn", "All restaurants"],
  "/mon-an": ["Tất cả món ăn", "All dishes"],
  "/bai-viet": ["Bài viết ẩm thực", "Food stories"],
  "/tuyen-chon": ["Danh sách tuyển chọn", "Editorial selections"],
  "/bo-suu-tap": ["Bộ sưu tập", "Collections"],
  "/random": ["Random", "Random"],
  "/tai-khoan": ["Tài khoản", "Account"],
  "/cai-dat": ["Cài đặt", "Settings"],
  "/quan-tri": ["Quản trị nội dung", "Content administration"],
  "/thong-bao": ["Thông báo", "Notifications"],
  "/dieu-khoan": ["Điều khoản sử dụng", "Terms of Use"],
};

function Breadcrumb({ page }: { page: Exclude<CatalogPage, { kind: "discovery" }> }) {
  const { locale, path, kind } = page;
  const en = locale === "en";
  const home = catalogHref("/", locale);
  const links = [{ label: "GrabMeFood", href: home }];
  let current: string;

  if (kind === "restaurant" || kind === "dish") {
    const { restaurant } = page;
    links.push({ label: en ? "Restaurants" : "Quán ăn", href: catalogHref("/quan", locale) });
    if (kind === "restaurant") {
      const [areaId] = restaurant.areaIds;
      if (restaurant.area) links.push({ label: restaurant.area,
        href: areaId ? catalogHref("/", locale, new URLSearchParams({ area: areaId }).toString()) : home });
      current = restaurant.name;
    } else {
      links.push({ label: restaurant.name, href: restaurant.href });
      current = page.restaurant.dish.name;
    }
  } else if (kind === "article" || kind === "selection") {
    const stories = kind === "article";
    links.push({ label: stories ? (en ? "Stories" : "Câu chuyện") : (en ? "Selections" : "Tuyển chọn"),
      href: catalogHref(stories ? "/bai-viet" : "/tuyen-chon", locale) });
    current = stories ? page.article.title : page.selection.title;
  } else if (kind === "missing") {
    current = en ? "Page not found" : "Không tìm thấy trang";
  } else if (kind === "unavailable") {
    current = en ? "Unable to load the catalog" : "Không tải được dữ liệu quán";
  } else {
    current = (pageTitles[path] ?? pageTitles["/tai-khoan"])[en ? 1 : 0];
  }

  const width = path === "/cai-dat" ? "settings" : path === "/quan-tri" ? "admin"
    : kind === "private" ? "account" : ["article", "selection", "terms"].includes(kind) ? "article" : undefined;
  return <nav aria-label={en ? "Breadcrumb" : "Đường dẫn"} className="breadcrumb" data-width={width}>
    <ol>
      {links.map(({ label, href }, index) => <li key={index}><a href={href}>{label}</a></li>)}
      <li aria-current="page">{current}</li>
    </ol>
  </nav>;
}

function reviewDescription(description: string) {
  const copy = description.trim();
  return copy && !/[.!?…]$/.test(copy) ? copy + "." : copy;
}

function restaurantReview({ restaurant, locale }: Extract<CatalogPage, { kind: "restaurant" }>): EditorialReviewData {
  const { name, area, address, description, dishes } = restaurant;
  const place = [area, address].filter(Boolean).join(" · ");
  const dishesToTry = new Intl.ListFormat(locale, { type: "conjunction" })
    .format(dishes.slice(0, 3).map(dish => dish.name));
  const en = locale === "en";
  return {
    eyebrow: en ? "Editorial review" : "Góc nhìn biên tập",
    heading: en ? "Restaurant review" : "Đánh giá về quán",
    body: [
      en ? `${name} is a stop to consider when planning an everyday meal${place ? ` in this part of town (${place})` : ""}.`
        : `Nếu đang tìm chỗ ăn cho một bữa thường ngày, bạn có thể bắt đầu với ${name}${place ? ` (${place})` : ""}.`,
      reviewDescription(description),
      dishesToTry
        ? en ? `Start with ${dishesToTry}. The dish pages offer a closer look at what each option brings to the table.`
          : `Có thể bắt đầu với ${dishesToTry}. Xem từng món để chọn phần ăn hợp khẩu vị và ngân sách của mình.`
        : en ? "Check the current menu before planning a visit." : "Bạn có thể hỏi quán về thực đơn hiện tại trước khi ghé.",
    ].filter(Boolean).join(" "),
    highlights: [area, dishes.length ? en ? `${dishes.length} ${dishes.length === 1 ? "dish" : "dishes"} listed`
      : `${dishes.length} món trong cẩm nang` : "", en ? "Everyday dining idea" : "Gợi ý bữa ăn thường ngày"].filter(Boolean),
  };
}

function dishReview({ restaurant, locale }: Extract<CatalogPage, { kind: "dish" }>): EditorialReviewData {
  const { dish, name, area } = restaurant;
  const en = locale === "en";
  return {
    eyebrow: en ? "Editorial review" : "Góc nhìn biên tập",
    heading: en ? "Dish review" : "Đánh giá về món",
    body: [
      en ? `If you're deciding what to order at ${name}, start by taking a closer look at ${dish.name}.`
        : `Khi cân nhắc gọi gì ở ${name}, bạn có thể bắt đầu với món ${dish.name}.`,
      reviewDescription(dish.description),
      dish.price
        ? en ? "Use the listed price as a budget reference when comparing dishes from this restaurant."
          : "Bạn có thể dựa vào mức giá tham khảo để so sánh các món của quán."
        : en ? "Browse the restaurant's other dishes to see what else might suit your appetite."
          : "Bạn có thể xem thêm các món của quán để chọn phần ăn phù hợp với mình.",
    ].filter(Boolean).join(" "),
    highlights: [area, en ? "Everyday dining idea" : "Gợi ý bữa ăn thường ngày"].filter(Boolean),
  };
}

function Wordmark({ locale }: { locale: Locale }) {
  return <a aria-label={locale === "en" ? "GrabMeFood, home" : "GrabMeFood, trang chủ"}
    className="wordmark" href={catalogHref("/", locale)}>
    <BrandLogo size="sm" />
    <span>GrabMeFood</span>
  </a>;
}

function scrollCurrentPageToTop(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const normalize = (path: string) => path.replace(/\/$/, "") || "/";
  if (normalize(event.currentTarget.pathname) !== normalize(window.location.pathname)) return;
  event.preventDefault();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

export function App({ page }: { page: CatalogPage }) {
  const { locale } = page;
  const account = useAccount();
  const isAdmin = account.status === "signed-in" && Boolean(account.isAdmin);
  const en = locale === "en";
  const text = (vi: string, english: string) => en ? english : vi;
  const home = catalogHref("/", locale);
  const alternate = en ? "vi" : "en";
  const alternateHref = catalogHref(page.path, alternate,
    page.kind === "discovery" || page.kind === "private" ? page.search : "");
  const language = (className?: string) => <a className={className} href={alternateHref} lang={alternate}>
    {text("English", "Tiếng Việt")}
  </a>;
  const selectionsIndex = page.kind === "selections";
  const editorialItems = page.kind === "selections" ? page.selections : page.kind === "articles" ? page.articles : null;
  const current = (active: boolean) => active ? "page" : undefined;
  const detail = page.kind === "restaurant" || page.kind === "dish";
  const breadcrumb = page.kind === "discovery" ? null : <Breadcrumb page={page} />;
  return (
    <div className="site-shell">
      <div className="site-topbar">
        <div className="site-topbar__inner">
          <a className="site-topbar__location" href={`${home}#explore`}>
            {text("ĐH Công nghệ Thông tin (UIT) · Cẩm nang ẩm thực TP.HCM", "UIT Campus · Ho Chi Minh City Food Guide")}
          </a>
          <div className="site-topbar__links">
            {isAdmin && <a href={catalogHref("/quan-tri", locale)} aria-current={current(page.path === "/quan-tri")}>{text("Quản trị", "Admin")}</a>}
            <a href={catalogHref("/cai-dat", locale)} aria-current={current(page.path === "/cai-dat")}>{text("Cài đặt", "Settings")}</a>
            {language("site-topbar__language")}
          </div>
        </div>
      </div>
      <div className="site-header-bar">
        <header className="site-header">
          <Wordmark locale={locale} />
          <nav aria-label={en ? "Main navigation" : "Điều hướng chính"} className="site-nav">
            <a href={home} onClick={scrollCurrentPageToTop} aria-current={current(page.kind === "discovery" || page.kind === "restaurants" || page.kind === "dishes" || detail)}>{text("Khám phá", "Explore")}</a>
            <a href={catalogHref("/bai-viet", locale)} onClick={scrollCurrentPageToTop} aria-current={current(page.kind === "article" || page.kind === "articles")}>{text("Câu chuyện", "Story")}</a>
            <a href={catalogHref("/tuyen-chon", locale)} onClick={scrollCurrentPageToTop} aria-current={current(page.kind === "selection" || page.kind === "selections")}>{text("Tuyển chọn", "Selections")}</a>
            <a href={catalogHref("/bo-suu-tap", locale)} onClick={scrollCurrentPageToTop} aria-current={current(page.path === "/bo-suu-tap")}>{text("Đã lưu", "Saved")}</a>
            <a href={catalogHref("/random", locale)} onClick={scrollCurrentPageToTop} aria-current={current(page.path === "/random")}>Random</a>
          </nav>
          <div className="site-header__actions">
            <NotificationBell locale={locale} />
            {language("site-nav__lang")}
            <AccountHeaderButton locale={locale} current={page.path.startsWith("/tai-khoan")} />
          </div>
        </header>
      </div>
      {!detail && breadcrumb}
      {page.kind === "private" && (page.path === "/quan-tri" ? <AdminPage locale={locale} />
        : <AccountPages path={page.path} locale={locale} search={page.search} />)}
      {page.kind === "selection" && <EditorialSelection selection={page.selection} />}

      {page.kind === "article" && <ArticleDetail article={page.article} />}
      {page.kind === "terms" && <ArticleDetail article={{ title: pageTitles[page.path][en ? 1 : 0],
        paragraphs: termsParagraphs[locale] }} />}
      {editorialItems && <main className="catalog-detail editorial-index">
        <header className="page-banner"><h1>{pageTitles[page.path][en ? 1 : 0]}</h1></header>
        {editorialItems.length ? <EditorialCardGrid items={editorialItems} heading="h2" stories={!selectionsIndex} category={selectionsIndex
          ? (en ? "Selection" : "Tuyển chọn")
          : text("Bài viết", "Story")} />
          : <p className="empty-state">{selectionsIndex
            ? (en ? "No public selections yet." : "Chưa có tuyển chọn công khai.")
            : (en ? "No public stories yet." : "Chưa có bài viết công khai.")}</p>}
      </main>}
      {page.kind === "restaurants" && <main className="catalog-detail editorial-index">
        <header className="page-banner">
          <h1>{pageTitles[page.path][en ? 1 : 0]}</h1>
          <p className="results__count">
            {page.catalog.length} {text("quán ăn", page.catalog.length === 1 ? "restaurant" : "restaurants")}
          </p>
        </header>
        {page.catalog.length ? <RestaurantCardGrid heading="h2" id="all-restaurants" locale={locale}
          restaurants={page.catalog.map(restaurant => ({ ...restaurant, dishes: restaurant.dishes.map(d => d.name) }))} />
          : <p className="empty-state">{text("Chưa có quán công khai.", "No public restaurants yet.")}</p>}
      </main>}
      {page.kind === "dishes" && <main className="catalog-detail editorial-index">
        <header className="page-banner">
          <h1>{pageTitles[page.path][en ? 1 : 0]}</h1>
          <p className="results__count">
            {page.dishes.length} {text("món ăn", page.dishes.length === 1 ? "dish" : "dishes")}
          </p>
        </header>
        {page.dishes.length ? <DishCardGrid heading="h2" id="all-dishes" locale={locale} dishes={page.dishes} />
          : <p className="empty-state">{text("Chưa có món công khai.", "No public dishes yet.")}</p>}
      </main>}
       {page.kind === "discovery" && <CatalogDiscovery locale={locale} serverFilters={page.filters} articles={page.articles}
         selections={page.selections} featuredDishes={page.featuredDishes} restaurants={page.catalog.map(
         (restaurant) => ({ ...restaurant, dishes: restaurant.dishes.map(d => d.name) }),
      )} />}
      {page.kind === "restaurant" && <RestaurantDetail locale={locale} breadcrumb={breadcrumb} restaurant={{
         ...page.restaurant,
         review: restaurantReview(page),
         nearbyRestaurants: page.nearbyRestaurants,
         nearbyHeading: en ? "Nearby Restaurants" : "Quán gần đó",
         seeMoreHref: catalogHref("/quan", locale),
         seeMoreLabel: en ? "See more restaurants" : "Xem thêm quán",
         map: page.restaurant.mapEmbed && page.restaurant.mapUrl ? {
           embedUrl: page.restaurant.mapEmbed, mapsUrl: page.restaurant.mapUrl,
           frameTitle: en ? `Map: ${page.restaurant.name}` : `Bản đồ: ${page.restaurant.name}`,
           heading: en ? "Reference location" : "Vị trí tham chiếu",
           linkLabel: en ? "View on Google Maps" : "Xem trên Google Maps",
           unavailableLabel: en ? "Map unavailable. Open Google Maps below." : "Không tải được bản đồ. Mở Google Maps bên dưới.",
           fallbackLabel: en ? "If the map is blank or blocked, use View on Google Maps." : "Nếu bản đồ trống hoặc bị chặn, chọn Xem trên Google Maps.",
         } : undefined,
         dishes: { heading: en ? "Dishes" : "Các món", items: page.restaurant.dishes.map(d => ({
           id: d.id, name: d.name, href: d.href, media: d.media ?? page.restaurant.media, price: d.price,
         })) },
       }} actions={<SaveButton locale={locale} kind="restaurant" targetId={page.restaurant.id} previewMedia={page.restaurant.media} />}
         locationFallback={!(page.restaurant.mapEmbed && page.restaurant.mapUrl) && <section aria-labelledby="location-heading" className="restaurant-detail__section">
           <h2 id="location-heading">{en ? "Location" : "Vị trí"}</h2>
           {page.restaurant.mapUrl
             ? <a href={page.restaurant.mapUrl} target="_blank" rel="noopener noreferrer">
                 {en ? "View on Google Maps" : "Xem trên Google Maps"}
               </a>
             : <p>{en ? "No verified map location" : "Chưa có vị trí bản đồ được xác minh"}</p>}
         </section>}>
        <CommentsSection kind="restaurant" targetId={page.restaurant.id} locale={locale} />
      </RestaurantDetail>}
      {page.kind === "dish" && <DishDetail locale={locale} breadcrumb={breadcrumb} dish={{
        ...page.restaurant.dish,
        review: dishReview(page),
        parentRestaurant: { name: page.restaurant.name, href: page.restaurant.href, label: en ? "Restaurant" : "Quán" },
        price: page.restaurant.dish.price ? { formattedValue: page.restaurant.dish.price, demoLabel: text("Giá minh họa", "Demo price") } : undefined,
      }} actions={<SaveButton locale={locale} kind="dish" targetId={page.restaurant.dish.id}
        previewMedia={page.restaurant.dish.media ?? page.restaurant.media} />}>
        <CommentsSection kind="dish" targetId={page.restaurant.dish.id} locale={locale} />
      </DishDetail>}
      {page.kind === "unavailable" && <main className="catalog-detail">
        <h1>{en ? "Unable to load the catalog" : "Không tải được dữ liệu quán"}</h1>
        <a href={catalogHref(page.path, locale)}>{en ? "Try again" : "Thử lại"}</a>
      </main>}
      {page.kind === "missing" && <main className="catalog-detail">
        <h1>{en ? "Page not found" : "Không tìm thấy trang"}</h1>
        <a href={home}>{en ? "Back to discovery" : "Về trang khám phá"}</a>
      </main>}
      <div className="site-footer-bar">
        <footer className="site-footer">
          <div className="site-footer__grid">
            <div>
              <Wordmark locale={locale} />
              <p>{text("GrabMeFood · Cẩm nang khám phá ẩm thực quanh ĐH CNTT (UIT) và TP.HCM.",
                "GrabMeFood · Culinary guide around UIT and Ho Chi Minh City.")}</p>
            </div>
            <div>
              <p className="site-footer__title">{text("Khám phá", "Explore")}</p>
              <ul>
                <li><a href={home}>{text("Trang chủ", "Home")}</a></li>
                <li><a href={catalogHref("/bai-viet", locale)}>{text("Câu chuyện", "Stories")}</a></li>
                <li><a href={catalogHref("/tuyen-chon", locale)}>{text("Tuyển chọn", "Selections")}</a></li>
                <li><a href={catalogHref("/random", locale)}>Random</a></li>
              </ul>
            </div>
            <div>
              <p className="site-footer__title">{text("Tài khoản & Tiện ích", "Account & Tools")}</p>
              <ul>
                <li><a href={catalogHref("/bo-suu-tap", locale)}>{text("Đã lưu", "Saved")}</a></li>
                <li><a href={catalogHref("/tai-khoan", locale)}>{text("Tài khoản", "Account")}</a></li>
                <li><a href={catalogHref("/cai-dat", locale)}>{text("Cài đặt", "Settings")}</a></li>
                {isAdmin && <li><a href={catalogHref("/quan-tri", locale)}>{text("Quản trị", "Admin")}</a></li>}
              </ul>
            </div>
            <div>
              <p className="site-footer__title">{text("Liên hệ & Cộng đồng", "Contact & Community")}</p>
              <p>{text("Trường ĐH Công nghệ Thông tin · ĐHQG TP.HCM", "University of Information Technology · VNU-HCM")}</p>
              <a href="mailto:contact@grabmefood.local">contact@grabmefood.local</a>
              <div className="site-footer__social">
                {(["Facebook", "Instagram", "YouTube"] as const).map((label, index) =>
                  <a key={label} href={page.kind === "discovery" ? "#explore" : `${home}#explore`}
                    aria-label={label} rel="noopener noreferrer">
                    <SiteIcon name={(["facebook", "instagram", "youtube"] as const)[index]} />
                  </a>)}
              </div>
            </div>
          </div>
          <div className="site-footer__bottom"><span>© 2026 GrabMeFood</span></div>
        </footer>
      </div>
    </div>
  );
}
