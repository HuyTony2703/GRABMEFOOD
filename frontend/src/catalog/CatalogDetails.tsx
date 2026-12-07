import type { ReactNode } from "react";
import { useState } from "react";

export interface CatalogDetailMedia {
  src: string;
  alt: string;
  credit: string;
}

export interface RestaurantDetailData {
  name: string;
  area: string;
  address?: string;
  description?: string;
  media?: CatalogDetailMedia;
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
    items: readonly { id: string; name: string; href: string }[];
  };
}

export interface DishDetailData {
  media?: CatalogDetailMedia;
  name: string;
  description?: string;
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

export function RestaurantDetail({
  restaurant,
  actions,
}: {
  restaurant: RestaurantDetailData;
  actions?: ReactNode;
}) {
  const [mapFailed, setMapFailed] = useState(false);
  const dishes = restaurant.dishes?.items.length ? restaurant.dishes : undefined;

  return (
    <main className="catalog-detail restaurant-detail">
      <header className="restaurant-detail__header">
        <h1>{restaurant.name}</h1>
        <div className="restaurant-detail__location">
          <p>{restaurant.area}</p>
          {restaurant.address && <address>{restaurant.address}</address>}
        </div>
        {restaurant.description && (
          <p className="catalog-detail__description">{restaurant.description}</p>
        )}
      </header>
      {actions}

      {restaurant.media && (
        <figure className="restaurant-detail__media">
          <img src={restaurant.media.src} alt={restaurant.media.alt} />
          <figcaption>{restaurant.media.credit}</figcaption>
        </figure>
      )}

      {(restaurant.map || dishes) && (
        <div className="restaurant-detail__sections">
          {restaurant.map && (
            <section
              aria-labelledby="restaurant-map-heading"
              className="restaurant-detail__section restaurant-detail__map"
            >
              <h2 id="restaurant-map-heading">{restaurant.map.heading}</h2>
              {restaurant.map.fallbackLabel && <p>{restaurant.map.fallbackLabel}</p>}
               <div className="restaurant-detail__map-frame">
               {mapFailed ? <p>{restaurant.map.unavailableLabel}</p> : <iframe
                 loading="lazy"
                 src={restaurant.map.embedUrl}
                 title={restaurant.map.frameTitle}
                 onError={() => setMapFailed(true)}
               />}
               <a href={restaurant.map.mapsUrl} target="_blank" rel="noopener noreferrer">{restaurant.map.linkLabel}</a>
               </div>
            </section>
          )}

          {dishes && (
            <section
              aria-labelledby="restaurant-dishes-heading"
              className="restaurant-detail__section restaurant-detail__dishes"
            >
              <h2 id="restaurant-dishes-heading">{dishes.heading}</h2>
              <ul>
                {dishes.items.map((dish) => (
                  <li key={dish.id}>
                    <a href={dish.href}>{dish.name}</a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </main>
  );
}

export function DishDetail({ dish, actions }: { dish: DishDetailData; actions?: ReactNode }) {
  return (
    <main className="catalog-detail dish-detail">
      <header className="dish-detail__header">
        <h1>{dish.name}</h1>
        {dish.description && (
          <p className="catalog-detail__description">{dish.description}</p>
        )}
      </header>
      {actions}

      {dish.media && <figure className="article-detail__media">
        <img src={dish.media.src} alt={dish.media.alt} />
        <figcaption>{dish.media.credit}</figcaption>
      </figure>}

      <p className="dish-detail__parent">
        <span>{dish.parentRestaurant.label}</span>
        <a href={dish.parentRestaurant.href}>{dish.parentRestaurant.name}</a>
      </p>

      {dish.price && (
        <p className="dish-detail__price">
          <span className="dish-detail__price-value">{dish.price.formattedValue}</span>
          <span className="dish-detail__price-label">{dish.price.demoLabel}</span>
        </p>
      )}
    </main>
  );
}
