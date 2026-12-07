import { expect, it } from "vitest";
import { adaptPublicCatalog } from "./publicCatalog";

it("keeps restaurants without dishes and maps every dish in both languages", () => {
  const records = adaptPublicCatalog({
    restaurants: [
      { id: "a", name_vi: "Quán A", name_en: "Place A", description_vi: "VI", description_en: "EN", address: "Demo" },
      { id: "b", name_vi: "Quán B", name_en: "Place B", description_vi: "", description_en: "", address: "Demo" },
    ],
    dishes: [
      { id: "d1", restaurant_id: "a", name_vi: "Món 1", name_en: "Dish 1", description_vi: "", description_en: "", price_vnd: 10000 },
      { id: "d2", restaurant_id: "a", name_vi: "Món 2", name_en: "Dish 2", description_vi: "", description_en: "", price_vnd: null },
    ], areas: [{ id: "area", name_vi: "Khu A", name_en: "Area A" }],
    restaurantAreas: [{ restaurant_id: "a", area_id: "area" }],
  });
  expect(records).toHaveLength(2);
  expect(records[0].dishes.map(d => d.name.en)).toEqual(["Dish 1", "Dish 2"]);
  expect(records[0].area.vi).toBe("Khu A");
  expect(records[0].areaIds).toEqual(["area"]);
  expect(records[1].dishes).toEqual([]);
  expect(records[0].dishes[1].price).toBeNull();
});
