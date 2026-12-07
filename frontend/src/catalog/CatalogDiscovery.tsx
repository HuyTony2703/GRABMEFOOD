import { useMemo, useState } from "react";
import { catalogHref, type Locale } from "./catalogPage";
import { SaveButton } from "../account/SaveButton";

export interface CatalogRestaurant {
  id: string;
  name: string;
  area: string;
  dishes: string[];
  href?: string;
  media?: { src: string; alt: string; credit: string };
}

interface CatalogDiscoveryProps {
  restaurants: CatalogRestaurant[];
  articles?: { title: string; href: string; media?: { src: string; alt: string; credit: string } }[];
  locale?: Locale;
  serverFilters?: { query: string; area: string; areas: { id: string; name: string }[] };
}

const AREAS = [
  "Quanh KTX khu A",
  "Quanh KTX khu B",
  "Quanh chợ đêm Làng Đại học",
];

function includesText(value: string, query: string) {
  return value.toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi"));
}

export function CatalogDiscovery({ restaurants, articles = [], locale = "vi", serverFilters }: CatalogDiscoveryProps) {
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const areas = locale === "en" ? Array.from(new Set(restaurants.map(({ area }) => area))) : AREAS;
  const [query, setQuery] = useState(serverFilters?.query ?? "");
  const [area, setArea] = useState(serverFilters?.area ?? "");
  const normalizedQuery = query.trim();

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
      <div className="discovery__intro">
        <p className="discovery__location">{text("Làng Đại học · ĐHQG TP.HCM", "University Village · VNU-HCM")}</p>
        <h1>{text("Tìm quán ăn theo cách của bạn", "Find your next place to eat")}</h1>
        <p className="discovery__description">
          {text("Những hương vị thân quen quanh Làng Đại học, bắt đầu từ điều bạn đang muốn khám phá.",
            "Explore familiar flavors around University Village, starting with what you feel like eating.")}
        </p>
      </div>

       <form action="/" method="get"
         onSubmit={serverFilters ? undefined : event => event.preventDefault()}
        aria-label={text("Tìm quán và món", "Find restaurants and dishes")}
        className="discovery__search"
        id="explore"
        role="search"
       >
         {locale === "en" && <input type="hidden" name="lang" value="en" />}
        <div className="field">
          <label htmlFor="catalog-search">{text("Tìm theo quán hoặc món", "Search by restaurant or dish")}</label>
          <input
            autoComplete="off"
             id="catalog-search"
             name="q"
             maxLength={200}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={text("Ví dụ: bún bò, cơm tấm...", "Try mushroom vermicelli…")}
            type="search"
            value={query}
          />
        </div>
        <div className="field field--area">
          <label htmlFor="catalog-area">{text("Khu vực", "Area")}</label>
          <select
             id="catalog-area"
             name="area"
            onChange={(event) => setArea(event.target.value)}
            value={area}
          >
            <option value="">{text("Tất cả khu vực", "All areas")}</option>
             {serverFilters ? serverFilters.areas.map(option => (
               <option key={option.id} value={option.id}>{option.name}</option>
             )) : areas.map((areaName) => (
              <option key={areaName} value={areaName}>
                {areaName}
              </option>
            ))}
          </select>
         </div>
          <input type="hidden" name="lang" value={locale} />
          <button type="submit">{text("Tìm kiếm", "Search")}</button>
       </form>

       {!normalizedQuery && !area && <section
        aria-labelledby="editorial-title"
        className="editorial-feature"
        id="editorial"
      >
         <figure className="editorial-feature__art">
           <img src="/assets/pho.png" alt={text("Minh họa món phở", "Illustration of pho")} />
           <figcaption>{text("Minh họa GrabMeFood · Không phải ảnh quán thật", "GrabMeFood illustration · Not a photo of a real restaurant")}</figcaption>
         </figure>
        <div className="editorial-feature__copy">
          <p className="editorial-feature__eyebrow">
            {text("Gợi ý biên tập · minh họa", "Editor's pick · illustration")}
          </p>
          <h2 id="editorial-title">{text("Một vòng quanh những hương vị thân quen", "A tour of familiar flavors")}</h2>
          <p>
            {text("Bắt đầu từ món bạn yêu thích, rồi khám phá câu chuyện ẩm thực gần mình.",
              "Start with a favorite dish, then explore the food stories around you.")}
          </p>
          <a href="#explore">{text("Khám phá quán ăn", "Explore restaurants")} <span aria-hidden="true">↗</span></a>
        </div>
       </section>}

      <section aria-labelledby="results-heading" className="results">
        <div className="results__heading">
          <h2 id="results-heading">{text("Quán quanh bạn", "Restaurants near you")}</h2>
          <p aria-live="polite" className="results__count">
            {results.length} {text("quán phù hợp", results.length === 1 ? "matching restaurant" : "matching restaurants")}
          </p>
        </div>

        {results.length > 0 ? (
          <div className="restaurant-list">
            {results.map((restaurant) => (
              <article
                aria-labelledby={`restaurant-${restaurant.id}`}
                className="restaurant"
                key={restaurant.id}
               >
                {restaurant.media && <figure className="restaurant__media">
                  <img src={restaurant.media.src} alt={restaurant.media.alt} loading="lazy" />
                  <figcaption>{restaurant.media.credit}</figcaption>
                </figure>}
                <SaveButton kind="restaurant" targetId={restaurant.id} locale={locale} />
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
       </section>
       {articles.length > 0 && !normalizedQuery && !area && (
         <section className="discovery-stories" aria-labelledby="discovery-stories-title">
           <div className="discovery-stories__heading">
             <div>
               <p className="discovery__location">{text("Góc biên tập", "From the editors")}</p>
               <h2 id="discovery-stories-title">{text("Câu chuyện ẩm thực", "Food stories")}</h2>
             </div>
             <a href={catalogHref("/bai-viet", locale)}>{text("Xem tất cả bài viết", "Explore all stories")} <span aria-hidden="true">↗</span></a>
           </div>
           <div className="discovery-stories__grid">
             {articles.map(article => <div className="discovery-stories__card" key={article.href}>
               {article.media && <figure>
                 <img src={article.media.src} alt={article.media.alt} loading="lazy" />
                 <figcaption>{article.media.credit}</figcaption>
               </figure>}
               <p>{text("Bài viết · Nội dung demo", "Story · Demo content")}</p>
               <h3><a href={article.href}>{article.title}</a></h3>
             </div>)}
           </div>
         </section>
       )}
    </main>
  );
}
