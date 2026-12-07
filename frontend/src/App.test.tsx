import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "./App";
import { render as renderPage } from "./entry-server";
import { resolveCatalogPage } from "./catalog/catalogPage";
import { restaurants } from "./catalog/catalog.test-data";
const discovery = resolveCatalogPage("/", "", restaurants);

afterEach(cleanup);

describe("App server rendering", () => {
  it("renders the discovery page and labelled search controls before client JavaScript", () => {
    const html = renderToStaticMarkup(<App page={discovery} />);

    expect(html).toContain('aria-label="Điều hướng chính"');
    expect(html).toContain("Tìm quán ăn theo cách của bạn");
    expect(html).toContain("Gợi ý biên tập · minh họa");
    expect(html).toContain("<main");
    expect(html).toContain('role="search"');
    expect(html).toContain("Tìm theo quán hoặc món");
    expect(html).toContain("Khu vực");
    expect(html).toContain('href="/quan/bep-lau-tre"');
  });

  it("keeps heading levels ordered and the editorial feature separate from results", () => {
    render(<App page={discovery} />);

    expect(
      screen.getAllByRole("heading").map((heading) => heading.tagName),
    ).toEqual(["H1", "H2", "H2", "H3", "H3"]);

    const feature = screen.getByRole("region", {
      name: "Một vòng quanh những hương vị thân quen",
    });
    const results = screen.getByRole("region", { name: "Quán quanh bạn" });

    expect(within(feature).queryByRole("article")).toBeNull();
    expect(
      within(results).getByRole("link", { name: "Bếp Lá Tre" }),
    ).toBeTruthy();
  });

  it("finds a restaurant by dish name", () => {
    render(<App page={resolveCatalogPage("/", "?q=bún+nấm", restaurants)} />);
    expect(screen.getByRole("link", { name: "Bếp Lá Tre" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /^Góc Bếp Mưa/ })).toBeNull();
  });

  it("renders the dish link in SSR HTML and preserves English on the return link", () => {
    const restaurant = renderPage("/quan/bep-lau-tre", "?lang=en", restaurants);
    expect(restaurant).toMatchObject({ status: 200, locale: "en" });
    expect(restaurant.markup).toContain('href="/quan/bep-lau-tre/mon/bun-nam?lang=en"');
    const dish = renderPage("/quan/bep-lau-tre/mon/bun-nam", "?lang=en", restaurants);
    expect(dish.markup).toContain("Mushroom vermicelli");
    expect(dish.markup).toContain('href="/quan/bep-lau-tre?lang=en"');
    expect(dish.markup).toContain("Demo price");
  });

  it.each(["/unknown", "/quan/goc-bep-mua/mon/bun-nam", "/quan/bep-lau-tre/mon/%ZZ"])(
    "returns a 404 without exposing unrelated dish content for %s",
    (pathname) => {
      const page = renderPage(pathname, "", restaurants);
      expect(page.status).toBe(404);
      expect(page.markup).not.toContain("Bún nấm");
    },
  );
});
