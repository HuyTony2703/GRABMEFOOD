import { useEffect, useMemo, useState } from "react";
import { catalogHref, type Locale } from "./catalogPage";
import { SaveButton } from "../account/SaveButton";
import { useAccount } from "../account/AccountProvider";
import { defaultAreaKey, readPreference } from "../account/displayPreferences";
import { SiteIcon } from "../SiteIcon";
import { DiscoveryHero } from "./DiscoveryHero";

export interface CatalogRestaurant {
  id: string;
  name: string;
  area: string;
  dishes: string[];
  href?: string;
  media?: { src: string; alt: string; credit: string };
}

type Media = NonNullable<CatalogRestaurant["media"]>;
interface EditorialItem { title: string; href: string; media?: Media; summary?: string; description?: string }
interface FeaturedDish { id: string; name: string; price: string; restaurantName: string; restaurantHref: string; href: string; media?: Media }

interface CatalogDiscoveryProps {
  restaurants: CatalogRestaurant[];
  articles?: EditorialItem[];
  selections?: EditorialItem[];
  featuredDishes?: FeaturedDish[];
  locale?: Locale;
  serverFilters?: { query: string; area: string; areas: { id: string; name: string }[] };
}

const AREAS = [
  "Quanh KTX khu A",
  "Quanh KTX khu B",
  "Quanh chợ đêm Làng Đại học",
];

const SHORTCUTS = [
  ["/bo-suu-tap", "bookmark", "Đã lưu", "Saved"],
  ["/tai-khoan", "user", "Tài khoản", "Account"],
  ["/cai-dat", "settings", "Cài đặt", "Settings"],
  ["/quan-tri", "shield", "Quản trị", "Admin"],
] as const;
const INITIAL_CARDS = 3;

function CardMedia({ media, href, className }: { media: Media; href: string; className?: string }) {
  return <figure className={className}>
    <a className="card-media-link" href={href} tabIndex={-1}>
      <img src={media.src} alt={media.alt} loading="lazy" />
    </a>
    <figcaption className="sr-only">{media.credit}</figcaption>
  </figure>;
}

function includesText(value: string, query: string) {
  return value.toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi"));
}

export function CatalogDiscovery({ restaurants, articles = [], selections = [], featuredDishes = [],
  locale = "vi", serverFilters }: CatalogDiscoveryProps) {
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const areas = locale === "en" ? Array.from(new Set(restaurants.map(({ area }) => area))) : AREAS;
  const { userMeta } = useAccount();
  const [query, setQuery] = useState(serverFilters?.query ?? "");
  const [area, setArea] = useState(serverFilters?.area ?? "");
  const [visibleSelections, setVisibleSelections] = useState(INITIAL_CARDS);
  const [visibleDishes, setVisibleDishes] = useState(INITIAL_CARDS);
  const [visibleRestaurants, setVisibleRestaurants] = useState(INITIAL_CARDS);
  const [visibleArticles, setVisibleArticles] = useState(INITIAL_CARDS);
  const normalizedQuery = query.trim();
  const browsing = !normalizedQuery && !area;
  const chipAreas = serverFilters?.areas ?? areas.map(name => ({ id: name, name }));
  const areaChips = [{ id: "", name: text("Tất cả khu vực", "All areas") }, ...chipAreas];

  useEffect(() => {
    if (!serverFilters) return;
    const params = new URLSearchParams(window.location.search);
    if (params.has("q") || params.has("area")) return;
    const preferred = readPreference(defaultAreaKey) ?? userMeta?.default_area;
    if (typeof preferred !== "string" || !serverFilters.areas.some(option => option.id === preferred)) return;
    params.set("area", preferred);
    window.location.replace(catalogHref("/", locale, params.toString()) + window.location.hash);
  }, [locale, serverFilters, userMeta?.default_area]);

  const results = useMemo(
    () =>
      restaurants.flatMap((restaurant) => {
        if (!serverFilters && area && restaurant.area !== area) return [];

        const matchingDishes = normalizedQuery
          ? restaurant.dishes.filter((dish) => includesText(dish, normalizedQuery))
          : [];
        const matchesRestaurant =
          !normalizedQuery || includesText(restaurant.name, normalizedQuery);

        if (!serverFilters && !matchesRestaurant && matchingDishes.length === 0) return [];

        return [{ ...restaurant, matchingDishes }];
      }),
    [area, normalizedQuery, restaurants, serverFilters],
  );

  return (
    <main className="discovery">
      <DiscoveryHero locale={locale} />

      <form action="/" method="get" onSubmit={serverFilters ? undefined : event => event.preventDefault()}
        aria-label={text("Tìm quán và món", "Find restaurants and dishes")}
        className="discovery__search" id="explore" role="search">
        <div className="field">
          <label htmlFor="catalog-search">{text("Tìm theo quán hoặc món", "Search by restaurant or dish")}</label>
          <input autoComplete="off" id="catalog-search" name="q" maxLength={200}
            onChange={event => setQuery(event.target.value)}
            placeholder={text("Ví dụ: bún bò, cơm tấm...", "Try mushroom vermicelli…")}
            type="search" value={query} />
        </div>
        <div className="field field--area">
          <label htmlFor="catalog-area">{text("Khu vực", "Area")}</label>
          <select id="catalog-area" name="area" value={area} onChange={event => setArea(event.target.value)}>
            <option value="">{text("Tất cả khu vực", "All areas")}</option>
            {chipAreas.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select>
        </div>
        <input type="hidden" name="lang" value={locale} />
        <button type="submit">{text("Tìm kiếm", "Search")}</button>
      </form>

      <div className="discovery-layout">
        <div className="discovery-main">
           {browsing && <section
            aria-labelledby="editorial-title"
            className="editorial-feature"
            id="editorial"
          >
             <figure className="editorial-feature__art">
               <img src="/assets/pho.png" alt={text("Minh họa món phở", "Illustration of pho")} />
               <figcaption className="sr-only">{text("Minh họa GrabMeFood · Không phải ảnh quán thật", "GrabMeFood illustration · Not a photo of a real restaurant")}</figcaption>
             </figure>
            <div className="editorial-feature__copy">
              <p className="editorial-feature__eyebrow">
                <span className="sr-only">{text("Gợi ý biên tập · minh họa", "Editor's pick · illustration")}</span>
                <span aria-hidden="true">{text("Gợi ý biên tập", "Editor's pick")}</span>
              </p>
              <h2 id="editorial-title">{text("Một vòng quanh những hương vị thân quen", "A tour of familiar flavors")}</h2>
              <p>
                {text("Bắt đầu từ món bạn yêu thích, rồi khám phá câu chuyện ẩm thực gần mình.",
                  "Start with a favorite dish, then explore the food stories around you.")}
              </p>
              <a href="#explore">{text("Khám phá quán ăn", "Explore restaurants")} <span aria-hidden="true">↗</span></a>
            </div>
           </section>}

           {browsing && selections.length > 0 && (
             <section className="discovery-selections" aria-labelledby="discovery-selections-title">
               <div className="discovery-stories__heading">
                 <h2 id="discovery-selections-title">{text("Tuyển chọn nổi bật", "Curated Selections")}</h2>
                 <a href={catalogHref("/tuyen-chon", locale)}>{text("Xem tất cả tuyển chọn", "View all selections")}</a>
               </div>
               <EditorialCardGrid items={selections.slice(0, visibleSelections)} category={text("Tuyển chọn", "Selection")}
                 id="featured-selections" />
               {selections.length > visibleSelections && <div className="section-more-wrap">
                 <button type="button" aria-controls="featured-selections" onClick={() => setVisibleSelections(count => count + 3)}>
                   {text("Xem thêm tuyển chọn", "Show more selections")}
                 </button>
               </div>}
             </section>
           )}
           {browsing && featuredDishes.length > 0 && (
             <section className="discovery-dishes" aria-labelledby="discovery-dishes-title">
               <h2 id="discovery-dishes-title">{text("Món ngon nên thử", "Featured Dishes")}</h2>
               <div className="editorial-card-grid" id="featured-dishes">
                 {featuredDishes.slice(0, visibleDishes).map(dish => <article className="dish-card" key={dish.id}>
                   <div className="dish-card__media-box">
                     {dish.media && <CardMedia className="dish-card__media" media={dish.media} href={dish.href} />}
                     <div className="dish-card__save-wrap">
                       <SaveButton kind="dish" targetId={dish.id} locale={locale} previewMedia={dish.media} />
                     </div>
                   </div>
                   <div className="dish-card__body">
                     <h3><a href={dish.href}>{dish.name}</a></h3>
                     <a href={dish.restaurantHref}>{dish.restaurantName}</a>
                     {dish.price && <span className="kind-badge dish-card__price">{dish.price}</span>}
                   </div>
                 </article>)}
               </div>
               {featuredDishes.length > visibleDishes && <div className="section-more-wrap">
                 <button type="button" aria-controls="featured-dishes" onClick={() => setVisibleDishes(count => count + 6)}>
                   {text(`Xem thêm món (còn ${featuredDishes.length - visibleDishes})`, "Show more dishes")}
                 </button>
               </div>}
             </section>
           )}
          <section aria-labelledby="results-heading" className={browsing ? "results results--browse" : "results"}>
            <div className="results__heading">
              <h2 id="results-heading">{text("Quán quanh bạn", "Restaurants near you")}</h2>
              <p aria-live="polite" className="results__count">
                {results.length} {text("quán phù hợp", results.length === 1 ? "matching restaurant" : "matching restaurants")}
              </p>
            </div>

            {results.length > 0 ? (
              <div className="restaurant-list" id="discovery-restaurants">
                {(browsing ? results.slice(0, visibleRestaurants) : results).map((restaurant) => (
                  <article
                    aria-labelledby={`restaurant-${restaurant.id}`}
                    className="restaurant"
                    key={restaurant.id}
                   >
                    <div className="restaurant__media-box">
                      {restaurant.media && <CardMedia className="restaurant__media" media={restaurant.media}
                        href={restaurant.href ?? catalogHref(`/quan/${restaurant.id}`, locale)} />}
                      <div className="restaurant__save-wrap">
                        <SaveButton kind="restaurant" targetId={restaurant.id} locale={locale} previewMedia={restaurant.media} />
                      </div>
                    </div>
                    <div className="restaurant__topline">
                      <span>{restaurant.area}</span>
                      <span aria-hidden="true" className="restaurant__rule" />
                    </div>
                    <h3 id={`restaurant-${restaurant.id}`}>
                      {restaurant.href ? <a href={restaurant.href}>{restaurant.name}</a> : restaurant.name}
                    </h3>
                    {restaurant.matchingDishes.length > 0 && (
                      <p className="restaurant__matches">
                        {text("Có món khớp:", "Matching dishes:")}{" "}
                        <span>{restaurant.matchingDishes.join(", ")}</span>
                      </p>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <p className="empty-state__title">{text("Chưa tìm thấy quán phù hợp.", "No matching restaurants.")}</p>
                <p>{text("Thử tên món/quán khác hoặc đổi khu vực.", "Try another restaurant or dish name, or change the area.")}</p>
              </div>
            )}
            {browsing && results.length > INITIAL_CARDS && <div className="section-more-wrap">
              {results.length > visibleRestaurants && <button type="button" aria-controls="discovery-restaurants"
                onClick={() => setVisibleRestaurants(count => count + 6)}>
                {text(`Xem thêm quán (còn ${results.length - visibleRestaurants})`, "Show more restaurants")}
              </button>}
              {visibleRestaurants > INITIAL_CARDS && <button type="button" aria-controls="discovery-restaurants"
                onClick={() => setVisibleRestaurants(INITIAL_CARDS)}>
                {text("Thu gọn", "Show fewer restaurants")}
              </button>}
            </div>}
           </section>
           {articles.length > 0 && browsing && (
             <section className="discovery-stories" aria-labelledby="discovery-stories-title">
               <div className="discovery-stories__heading">
                 <div>
                   <p className="discovery__location">{text("Góc biên tập", "From the editors")}</p>
                   <h2 id="discovery-stories-title">{text("Câu chuyện ẩm thực", "Food stories")}</h2>
                 </div>
                 <a href={catalogHref("/bai-viet", locale)}>{text("Xem tất cả bài viết", "Explore all stories")} <span aria-hidden="true">↗</span></a>
               </div>
               <EditorialCardGrid items={articles.slice(0, visibleArticles)} id="featured-stories"
                 category={text("Bài viết", "Story")} stories />
               {articles.length > visibleArticles && <div className="section-more-wrap">
                 <button type="button" aria-controls="featured-stories" onClick={() => setVisibleArticles(articles.length)}>
                   {text("Xem thêm bài viết", "Show more stories")}
                 </button>
               </div>}
             </section>
           )}
        </div>
        <aside className="discovery-sidebar" aria-label={text("Tiện ích khám phá", "Discovery sidebar")}>
          <div className="sidebar-card">
            <p className="sidebar-card__title">{text("Khu vực khám phá", "Explore by area")}</p>
            <ul className="sidebar-card__areas">
              {areaChips.map(({ id, name }) => {
                const active = (serverFilters?.area ?? area) === id;
                const params = new URLSearchParams({ area: id });
                if (query) params.set("q", query);
                return <li key={id}>{serverFilters
                  ? <a aria-current={active ? "true" : undefined}
                    href={catalogHref("/", locale, params.toString()) + "#results-heading"}>{name}</a>
                  : <button type="button" aria-pressed={active} onClick={() => setArea(id)}>{name}</button>}</li>;
              })}
            </ul>
          </div>
          <div className="sidebar-card sidebar-card--random">
            <p className="sidebar-card__title">{text("Hôm nay ăn gì?", "What should you eat today?")}</p>
            <p>{text("Để Random chọn một món hoặc quán từ những mục bạn đã lưu.",
              "Let Random pick a dish or restaurant from your saved items.")}</p>
            <a className="editorial-cta" href={catalogHref("/random", locale)}>
              {text("Thử Random", "Try Random")} <SiteIcon name="arrow" />
            </a>
          </div>
          <div className="sidebar-card">
            <p className="sidebar-card__title">{text("Lối tắt cá nhân", "Your shortcuts")}</p>
            <ul className="sidebar-card__shortcuts">
              {SHORTCUTS.map(([path, icon, vi, en]) => <li key={path}>
                <a href={catalogHref(path, locale)}><SiteIcon name={icon} /> {text(vi, en)}</a>
              </li>)}
            </ul>
          </div>
        </aside>
      </div>
    </main>
  );
}

export function EditorialCardGrid({ items, category, id, stories = false, heading: Heading = "h3" }: {
  items: EditorialItem[]; category: string; id?: string; stories?: boolean; heading?: "h2" | "h3";
}) {
  return <ul className="editorial-card-grid" id={id}>
    {items.map(item => <li className={stories ? "editorial-card discovery-stories__card" : "editorial-card"} key={item.href}>
      {item.media && <CardMedia media={item.media} href={item.href} />}
      <div className="editorial-card__body">
        <p className="editorial-card__category">{category}</p>
        <Heading><a href={item.href}>
          {item.title}
          <svg className="editorial-card__arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M4 12h15m-6-6 6 6-6 6" />
          </svg>
        </a></Heading>
        {(item.description || item.summary) && <p className={stories ? "editorial-card__desc discovery-stories__summary" : "editorial-card__desc"}>{item.description ?? item.summary}</p>}
      </div>
    </li>)}
  </ul>;
}
