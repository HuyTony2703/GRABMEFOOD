import { cleanup, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { DishDetail, RestaurantDetail } from "./CatalogDetails";

afterEach(cleanup);

const restaurant = {
  name: "Quán thử nghiệm",
  area: "Quanh KTX khu A",
  address: "Địa chỉ thử nghiệm",
  description: "Mô tả thử nghiệm cho component.",
  dishes: {
    heading: "Món trong quán",
    items: [
      { id: "dish-test-1", name: "Món thử nghiệm", href: "/test/dish-1" },
    ],
  },
};

describe("RestaurantDetail", () => {
  it("shows map fallback guidance even when the iframe emits no error event", () => {
    render(<RestaurantDetail restaurant={{ ...restaurant, map: {
      embedUrl: "https://maps.example.test/embed", mapsUrl: "https://maps.example.test/place",
      frameTitle: "Reference map", heading: "Location", linkLabel: "Open Google Maps",
      fallbackLabel: "If the map is blank, open Google Maps below.",
    } }} />);
    expect(screen.getByText("If the map is blank, open Google Maps below.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open Google Maps" }).getAttribute("href"))
      .toBe("https://maps.example.test/place");
  });
  it("renders the restaurant identity, address, and supplied dish destination", () => {
    render(<RestaurantDetail restaurant={restaurant} />);

    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Quán thử nghiệm" })).toBeTruthy();
    expect(screen.getByText("Quanh KTX khu A")).toBeTruthy();
    expect(screen.getByText("Địa chỉ thử nghiệm").tagName).toBe("ADDRESS");
    expect(screen.getByText("Mô tả thử nghiệm cho component.")).toBeTruthy();

    const dishes = screen.getByRole("region", { name: "Món trong quán" });
    expect(within(dishes).getByRole("link", { name: "Món thử nghiệm" }).getAttribute("href"))
      .toBe("/test/dish-1");
  });

  it("renders supplied image alternative text and visible provenance", () => {
    render(
      <RestaurantDetail
        restaurant={{
          ...restaurant,
          media: {
            src: "/test-only/restaurant.jpg",
            alt: "Ảnh thử nghiệm của quán",
            credit: "Nguồn minh họa thử nghiệm",
          },
        }}
      />,
    );

    expect(screen.getByRole("img", { name: "Ảnh thử nghiệm của quán" })).toBeTruthy();
    expect(screen.getByText("Nguồn minh họa thử nghiệm")).toBeTruthy();
  });

  it("renders a titled map and the supplied external Maps destination", () => {
    render(
      <RestaurantDetail
        restaurant={{
          ...restaurant,
          map: {
            embedUrl: "https://maps.example.test/embed",
            mapsUrl: "https://maps.example.test/place",
            frameTitle: "Bản đồ thử nghiệm",
            heading: "Vị trí",
            linkLabel: "Mở bản đồ thử nghiệm",
          },
        }}
      />,
    );

    expect(screen.getByTitle("Bản đồ thử nghiệm").getAttribute("src"))
      .toBe("https://maps.example.test/embed");
    const link = screen.getByRole("link", { name: "Mở bản đồ thử nghiệm" });
    expect(link.getAttribute("href")).toBe("https://maps.example.test/place");
    expect(link.parentElement?.className).toBe("restaurant-detail__map-frame");
  });

  it("omits absent media and map and an empty dish list", () => {
    render(
      <RestaurantDetail
        restaurant={{
          name: "Quán chưa có nội dung bổ sung",
          area: "Quanh KTX khu B",
          media: undefined,
          map: undefined,
          dishes: { heading: "Món", items: [] },
        }}
      />,
    );

    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByTitle(/bản đồ/i)).toBeNull();
    expect(screen.queryByRole("region", { name: "Món" })).toBeNull();
  });

  it("includes restaurant detail content in server-rendered HTML", () => {
    const html = renderToStaticMarkup(<RestaurantDetail restaurant={restaurant} />);

    expect(html).toContain("<h1>Quán thử nghiệm</h1>");
    expect(html).toContain("Món thử nghiệm");
    expect(html).toContain('href="/test/dish-1"');
  });
});

const dish = {
  name: "Món thử nghiệm",
  description: "Mô tả món thử nghiệm.",
  parentRestaurant: {
    name: "Quán thử nghiệm",
    href: "/test/restaurant-1",
    label: "Thuộc quán",
  },
  price: {
    formattedValue: "32.000 ₫",
    demoLabel: "Giá minh họa",
  },
};

describe("DishDetail", () => {
  it("renders dish content and the supplied parent restaurant link", () => {
    render(<DishDetail dish={dish} />);

    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Món thử nghiệm" })).toBeTruthy();
    expect(screen.getByText("Mô tả món thử nghiệm.")).toBeTruthy();
    expect(screen.getByText("Thuộc quán")).toBeTruthy();
    const restaurantLink = screen.getByRole("link", { name: "Quán thử nghiệm" });
    expect(restaurantLink.getAttribute("href")).toBe("/test/restaurant-1");
  });

  it("shows a supplied demo label alongside the optional price", () => {
    render(<DishDetail dish={dish} />);

    expect(screen.getByText("32.000 ₫")).toBeTruthy();
    expect(screen.getByText("Giá minh họa")).toBeTruthy();
  });

  it("omits price content when no price is supplied", () => {
    const { price: _price, ...dishWithoutPrice } = dish;
    render(<DishDetail dish={dishWithoutPrice} />);

    expect(screen.queryByText("32.000 ₫")).toBeNull();
    expect(screen.queryByText("Giá minh họa")).toBeNull();
  });

  it("includes dish content in server-rendered HTML", () => {
    const html = renderToStaticMarkup(<DishDetail dish={dish} />);

    expect(html).toContain("<h1>Món thử nghiệm</h1>");
    expect(html).toContain('href="/test/restaurant-1"');
    expect(html).toContain("Giá minh họa");
  });
});
