import type { ReactNode } from "react";
import { useState } from "react";
import { SiteIcon } from "../SiteIcon";
import type { Locale } from "./catalogPage";

export interface CatalogDetailMedia {
  src: string;
  alt: string;
  credit: string;
}

export interface EditorialReviewData {
  eyebrow: string;
  heading: string;
  body: string;
  highlights?: string[];
}

export interface RestaurantDetailData {
  name: string;
  area: string;
  address?: string;
  description?: string;
  media?: CatalogDetailMedia;
  review?: EditorialReviewData;
  map?: {
    embedUrl: string;
    mapsUrl: string;
    frameTitle: string;
    heading: string;
    linkLabel: string;
    unavailableLabel?: string;
    fallbackLabel?: string;
  };
  dishes?: {
    heading: string;
    items: readonly { id: string; name: string; href: string; media?: CatalogDetailMedia; price?: string }[];
  };
  nearbyRestaurants?: { id: string; name: string; area: string; href: string; media?: CatalogDetailMedia }[];
  nearbyHeading?: string;
  seeMoreHref?: string;
  seeMoreLabel?: string;
}

export interface DishDetailData {
  media?: CatalogDetailMedia;
  name: string;
  description?: string;
  review?: EditorialReviewData;
  parentRestaurant: {
    name: string;
    href: string;
    label: string;
  };
  price?: {
    formattedValue: string;
    demoLabel: string;
  };
}

function EditorialReview({ review }: { review: EditorialReviewData }) {
  return <section className="editorial-review" aria-labelledby="editorial-review-heading">
    <p className="editorial-review__eyebrow">{review.eyebrow}</p>
    <h2 id="editorial-review-heading">{review.heading}</h2>
    <p className="editorial-review__body">{review.body}</p>
    {review.highlights && review.highlights.length > 0 && <ul className="editorial-review__highlights">
      {review.highlights.map(highlight => <li key={highlight} className="kind-badge">{highlight}</li>)}
    </ul>}
  </section>;
}

function DetailHero({ media }: { media: CatalogDetailMedia }) {
  return <figure className="detail-hero-media">
    <img src={media.src} alt={media.alt} />
    <figcaption className="sr-only">{media.credit}</figcaption>
  </figure>;
}

interface DetailLayoutProps {
  locale?: Locale;
  breadcrumb?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}

export function RestaurantDetail({
  restaurant,
  locale = "vi",
  breadcrumb,
  actions,
  locationFallback,
  children,
}: DetailLayoutProps & {
  restaurant: RestaurantDetailData;
  locationFallback?: ReactNode;
}) {
  const en = locale === "en";
  const [mapFailed, setMapFailed] = useState(false);
  const dishes = restaurant.dishes?.items.length ? restaurant.dishes : undefined;

  return (
    <main className="catalog-detail restaurant-detail">
      {breadcrumb}
      {restaurant.media && <DetailHero media={restaurant.media} />}
      <header className="detail-header">
        <h1>{restaurant.name}</h1>
        {restaurant.area && restaurant.address && <p className="detail-header__subtitle">{restaurant.area} · {restaurant.address}</p>}
        <dl className="detail-metadata">
          {restaurant.area && <div><dt>{en ? "Area" : "Khu vực"}</dt><dd>{restaurant.area}</dd></div>}
          {restaurant.address && <div><dt>{en ? "Address" : "Địa chỉ"}</dt><dd><address>{restaurant.address}</address></dd></div>}
        </dl>
        {actions && <div className="detail-actions">{actions}</div>}
      </header>
      {restaurant.description && <p className="catalog-detail__description">{restaurant.description}</p>}
      {restaurant.review && <EditorialReview review={restaurant.review} />}
      {(restaurant.map || locationFallback || dishes) && (
        <div className="restaurant-detail__sections">
          {restaurant.map ? (
            <section
              aria-labelledby="restaurant-map-heading"
              className="restaurant-detail__section restaurant-detail__map"
            >
              <h2 id="restaurant-map-heading">{restaurant.map.heading}</h2>
              {restaurant.map.fallbackLabel && <p>{restaurant.map.fallbackLabel}</p>}
              <div className="restaurant-detail__map-frame">
                <a href={restaurant.map.mapsUrl} target="_blank" rel="noopener noreferrer">{restaurant.map.linkLabel}</a>
                {mapFailed ? <p>{restaurant.map.unavailableLabel}</p> : <iframe
                  loading="lazy"
                  src={restaurant.map.embedUrl}
                  title={restaurant.map.frameTitle}
                  onError={() => setMapFailed(true)}
                />}
              </div>
            </section>
          ) : locationFallback}

          {dishes && (
            <section
              aria-labelledby="restaurant-dishes-heading"
              className="restaurant-detail__section restaurant-detail__dishes"
            >
              <h2 id="restaurant-dishes-heading">{dishes.heading}</h2>
              <ul>
                {dishes.items.map((dish) => (
                  <li key={dish.id}>
                    <a href={dish.href}>
                      {dish.media && <img src={dish.media.src} alt={dish.media.alt} title={dish.media.credit}
                        width={76} height={58} loading="lazy" />}
                      <span className="restaurant-detail__dish-copy">
                        <strong>{dish.name}</strong>
                        {dish.price && <span className="restaurant-detail__dish-price">{dish.price}</span>}
                      </span>
                      <SiteIcon name="arrow" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      {!!restaurant.nearbyRestaurants?.length && <section className="nearby-restaurants" aria-labelledby="nearby-heading">
        <h2 id="nearby-heading">{restaurant.nearbyHeading ?? "Nearby Restaurants"}</h2>
        <ul className="nearby-restaurants__grid">
          {restaurant.nearbyRestaurants.map(place => <li key={place.id} className="nearby-card">
            <a className="nearby-card__link" href={place.href} aria-labelledby={`nearby-name-${place.id}`}>
              <span className="nearby-card__media">
                {place.media ? <img src={place.media.src} alt={place.media.alt} loading="lazy" /> : <SiteIcon name="utensils" />}
              </span>
              <div className="nearby-card__body">
                {place.area && <span className="nearby-card__area">{place.area}</span>}
                <h3 id={`nearby-name-${place.id}`}>{place.name}</h3>
              </div>
            </a>
            {place.media && <p className="sr-only">{place.media.credit}</p>}
          </li>)}
        </ul>
        <a className="nearby-restaurants__more" href={restaurant.seeMoreHref ?? "/"}>
          {restaurant.seeMoreLabel ?? "See more restaurants"} <SiteIcon name="arrow" />
        </a>
      </section>}
      {children}
    </main>
  );
}

export function DishDetail({ dish, locale = "vi", breadcrumb, actions, children }: DetailLayoutProps & { dish: DishDetailData }) {
  return (
    <main className="catalog-detail dish-detail">
      {breadcrumb}
      {dish.media && <DetailHero media={dish.media} />}
      <header className="detail-header">
        <h1>{dish.name}</h1>
        <p className="detail-header__subtitle">{dish.parentRestaurant.name}</p>
        <dl className="detail-metadata">
          <div>
            <dt>{dish.parentRestaurant.label}</dt>
            <dd><a href={dish.parentRestaurant.href}>{dish.parentRestaurant.name}</a></dd>
          </div>
          {dish.price && <div>
            <dt>{locale === "en" ? "Price" : "Giá"}</dt>
            <dd>
              <span className="dish-detail__price-value">{dish.price.formattedValue}</span>
              <span className="dish-detail__price-label sr-only">{dish.price.demoLabel}</span>
            </dd>
          </div>}
        </dl>
        {actions && <div className="detail-actions">{actions}</div>}
      </header>
      {dish.description && <p className="catalog-detail__description">{dish.description}</p>}
      {dish.review && <EditorialReview review={dish.review} />}
      {children}
    </main>
  );
}
