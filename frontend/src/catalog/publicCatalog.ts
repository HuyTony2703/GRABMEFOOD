type Text = { vi: string; en: string };
interface LocalizedName {
  id: string; name_vi: string; name_en: string;
}
interface RestaurantRow extends LocalizedName {
  description_vi: string; description_en: string; address: string;
  map_url?: string | null;
  latitude?: number | null; longitude?: number | null; image_key?: string | null;
}
interface DishRow extends LocalizedName {
  restaurant_id: string; description_vi: string; description_en: string;
  price_vnd: number | null;
  image_key?: string | null;
}
export interface PublicCatalogTables {
  restaurants: RestaurantRow[];
  dishes: DishRow[];
  areas: LocalizedName[];
  restaurantAreas: { restaurant_id: string; area_id: string }[];
}
const name = (row: LocalizedName): Text => ({ vi: row.name_vi, en: row.name_en });
export function adaptPublicCatalog(tables: PublicCatalogTables) {
  return tables.restaurants.map(restaurant => {
    const areaIds = tables.restaurantAreas
      .filter(link => link.restaurant_id === restaurant.id).map(link => link.area_id);
    const areas = tables.areas.filter(area => areaIds.includes(area.id));
    return {
      id: restaurant.id, name: restaurant.name_vi, localizedName: name(restaurant),
      areaIds, area: {
        vi: areas.map(area => area.name_vi).join(", "),
        en: areas.map(area => area.name_en).join(", "),
      },
      address: { vi: restaurant.address, en: restaurant.address },
      mapUrl: restaurant.map_url,
      latitude: restaurant.latitude, longitude: restaurant.longitude, imageKey: restaurant.image_key,
      description: { vi: restaurant.description_vi, en: restaurant.description_en },
      dishes: tables.dishes.filter(dish => dish.restaurant_id === restaurant.id).map(dish => ({
        id: dish.id, name: name(dish),
        description: { vi: dish.description_vi, en: dish.description_en },
        price: dish.price_vnd,
        imageKey: dish.image_key,
      })),
    };
  });
}
