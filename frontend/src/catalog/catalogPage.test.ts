import { expect, it } from "vitest";
import { resolveCatalogPage } from "./catalogPage";

const records = [{
  id: "r1", name: "Quán A", localizedName: { vi: "Quán A", en: "Place A" },
  area: { vi: "Khu A", en: "Area A" }, areaIds: ["area"],
  description: { vi: "", en: "" },
  dishes: [
    { id: "d1", name: { vi: "Phở", en: "Pho" }, description: { vi: "", en: "" }, price: 10000 },
    { id: "d2", name: { vi: "Cơm", en: "Rice" }, description: { vi: "", en: "" }, price: null },
  ],
}, {
  id: "r2", name: "Quán B", localizedName: { vi: "Quán B", en: "Place B" },
  area: { vi: "", en: "" }, areaIds: [], description: { vi: "", en: "" }, dishes: [],
}];

it("resolves the second dish and preserves restaurants with no dishes", () => {
  const page = resolveCatalogPage("/quan/r1/mon/d2", "?lang=en", records);
  expect(page.kind).toBe("dish");
  if (page.kind === "dish") expect(page.restaurant.dish.name).toBe("Rice");
  const restaurant = resolveCatalogPage("/quan/r2", "", records);
  expect(restaurant.kind).toBe("restaurant");
});

it("filters restaurant results by localized dish name and area", () => {
  const page = resolveCatalogPage("/", "?lang=en&q=rice&area=area", records);
  expect(page.kind).toBe("discovery");
  if (page.kind === "discovery") {
    expect(page.catalog.map(r => r.id)).toEqual(["r1"]);
    expect(page.catalog[0].name).toBe("Place A");
  }
});

it("returns empty results for literal filter syntax and rejects a dish under the wrong parent", () => {
  const page = resolveCatalogPage("/", "?q=" + encodeURIComponent("x),id.neq.null"), records);
  if (page.kind === "discovery") expect(page.catalog).toEqual([]);
  expect(resolveCatalogPage("/quan/r2/mon/d1", "", records).status).toBe(404);
});

it("resolves /quan and /mon-an full-listing pages in the active locale", () => {
  const allRestaurants = resolveCatalogPage("/quan", "?lang=en", records);
  expect(allRestaurants.kind).toBe("restaurants");
  if (allRestaurants.kind === "restaurants") {
    expect(allRestaurants.catalog.map(r => r.name)).toEqual(["Place A", "Place B"]);
  }

  const allDishes = resolveCatalogPage("/mon-an", "?lang=en", records);
  expect(allDishes.kind).toBe("dishes");
  if (allDishes.kind === "dishes") {
    expect(allDishes.dishes.map(d => d.name)).toEqual(["Pho", "Rice"]);
    expect(allDishes.dishes[0].restaurantName).toBe("Place A");
  }
});
