import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AccountContext, type AccountState } from "../account/AccountProvider";
import { CatalogDiscovery } from "./CatalogDiscovery";
import "../styles.css";

afterEach(cleanup);

function relativeLuminance(rgbColor: string) {
  const channels = rgbColor.match(/[\d.]+/g)?.slice(0, 3).map(Number);
  if (!channels || channels.length !== 3) {
    throw new Error(`Expected an RGB color, received ${rgbColor}`);
  }

  const [red, green, blue] = channels.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(foreground: string, background: string) {
  const foregroundLuminance = relativeLuminance(foreground);
  const backgroundLuminance = relativeLuminance(background);

  return (
    (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
    (Math.min(foregroundLuminance, backgroundLuminance) + 0.05)
  );
}

const testRestaurants = [
  {
    id: "test-1",
    name: "Bếp Mẫu",
    area: "Quanh KTX khu A",
    dishes: ["Bún bò mẫu", "Chè đậu xanh mẫu"],
  },
  {
    id: "test-2",
    name: "Góc Mẫu",
    area: "Quanh KTX khu B",
    dishes: ["Bánh cuốn mẫu"],
  },
];

describe("CatalogDiscovery", () => {
  it("shows public editorial stories with honest image credit and a link to all stories", () => {
    render(<CatalogDiscovery restaurants={testRestaurants} articles={[{
      title: "Chuyện bữa trưa", href: "/bai-viet/bua-trua",
      media: { src: "/assets/pho.png", alt: "Minh họa tô phở", credit: "Minh họa GrabMeFood · Không phải ảnh quán thật" },
    }]} />);
    expect(screen.getByRole("link", { name: "Chuyện bữa trưa" }).getAttribute("href")).toBe("/bai-viet/bua-trua");
    expect(screen.getByRole("img", { name: "Minh họa tô phở" })).toBeTruthy();
    expect(screen.getAllByText("Minh họa GrabMeFood · Không phải ảnh quán thật").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /xem tất cả bài viết/i }).getAttribute("href")).toBe("/bai-viet");
  });
  it("does not invent stories when no public articles exist", () => {
    render(<CatalogDiscovery restaurants={[]} articles={[]} />);
    expect(screen.queryByRole("heading", { name: /câu chuyện ẩm thực/i })).toBeNull();
  });
  it("renders shareable server filters with current query, area IDs and locale", () => {
    render(<CatalogDiscovery restaurants={testRestaurants} locale="en" serverFilters={{
      query: "rice", area: "a", areas: [{ id: "a", name: "Area A" }],
    }} />);
    const form = screen.getByRole("search");
    expect(form.tagName).toBe("FORM");
    expect(form.getAttribute("method")).toBe("get");
    expect(screen.getByRole("searchbox").getAttribute("name")).toBe("q");
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("rice");
    expect((screen.getByRole("combobox") as HTMLSelectElement).value).toBe("a");
    expect(screen.getByRole("button", { name: "Search" })).toBeTruthy();
  });
  it("exposes a named search landmark", () => {
    render(<CatalogDiscovery restaurants={[]} />);

    expect(screen.getByRole("search", { name: "Tìm quán và món" })).toBeTruthy();
  });

  it("returns restaurants when a dish name matches and identifies the matching dish", () => {
    render(<CatalogDiscovery restaurants={testRestaurants} />);

    fireEvent.change(screen.getByRole("searchbox", { name: "Tìm theo quán hoặc món" }), {
      target: { value: "bún bò" },
    });

    const results = screen.getAllByRole("article");
    expect(results).toHaveLength(1);
    expect(within(results[0]).getByRole("heading", { name: "Bếp Mẫu" })).toBeTruthy();
    expect(within(results[0]).getByText("Bún bò mẫu", { exact: false })).toBeTruthy();
    expect(screen.getByText("1 quán phù hợp")).toBeTruthy();
  });

  it("filters restaurants by the selected area", () => {
    render(<CatalogDiscovery restaurants={testRestaurants} />);

    fireEvent.change(screen.getByLabelText("Khu vực"), {
      target: { value: "Quanh KTX khu B" },
    });

    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Góc Mẫu" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Bếp Mẫu" })).toBeNull();
  });

  it("explains an empty search and offers a useful next step", () => {
    render(<CatalogDiscovery restaurants={[]} />);

    expect(screen.getByText(/chưa tìm thấy quán phù hợp/i)).toBeTruthy();
    expect(screen.getByText(/thử tên món\/quán khác hoặc đổi khu vực/i)).toBeTruthy();
  });
  it("keeps editorial suggestions out of filtered search results", () => {
    render(<CatalogDiscovery restaurants={[]} articles={[{ title: "Chuyện bữa trưa", href: "/bai-viet/bua-trua" }]} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "không có quán" } });
    expect(screen.queryByRole("heading", { name: "Câu chuyện ẩm thực" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Một vòng quanh những hương vị thân quen" })).toBeNull();
    expect(screen.getByText(/chưa tìm thấy quán phù hợp/i)).toBeTruthy();
  });

  it("provides a 3:1 contrast boundary for search controls", async () => {
    render(<CatalogDiscovery restaurants={[]} />);

    const search = screen.getByRole("searchbox", { name: "Tìm theo quán hoặc món" });
    const borderColor = getComputedStyle(search).borderTopColor;

    expect(contrastRatio(borderColor, "rgb(255, 255, 255)")).toBeGreaterThanOrEqual(3);
  });

  it("links Xem thêm controls to full-listing pages without a collapse button", () => {
    const manyRestaurants = Array.from({ length: 5 }, (_, i) => ({
      id: `r-${i + 1}`,
      name: `Quán ${i + 1}`,
      area: "Quanh KTX khu A",
      dishes: [`Món ${i + 1}`],
    }));
    const manyDishes = Array.from({ length: 5 }, (_, i) => ({
      id: `d-${i + 1}`,
      name: `Món ngon ${i + 1}`,
      price: "30.000 ₫",
      restaurantName: `Quán ${i + 1}`,
      restaurantHref: `/quan/r-${i + 1}`,
      href: `/quan/r-${i + 1}/mon/d-${i + 1}`,
    }));
    const manySelections = Array.from({ length: 4 }, (_, i) => ({
      title: `Tuyển chọn ${i + 1}`,
      href: `/tuyen-chon/tc-${i + 1}`,
    }));
    const manyArticles = Array.from({ length: 4 }, (_, i) => ({
      title: `Bài viết ${i + 1}`,
      href: `/bai-viet/bv-${i + 1}`,
    }));

    render(
      <CatalogDiscovery
        locale="en"
        restaurants={manyRestaurants}
        featuredDishes={manyDishes}
        selections={manySelections}
        articles={manyArticles}
      />,
    );

    expect(within(document.getElementById("discovery-restaurants")!).getAllByRole("article")).toHaveLength(3);
    expect(within(document.getElementById("featured-dishes")!).getAllByRole("article")).toHaveLength(3);
    expect(within(document.getElementById("featured-selections")!).getAllByRole("listitem")).toHaveLength(3);
    expect(within(document.getElementById("featured-stories")!).getAllByRole("listitem")).toHaveLength(3);

    expect(screen.getByRole("link", { name: /View more restaurants \(2 more\)/i }).getAttribute("href")).toBe("/quan?lang=en");
    expect(screen.getByRole("link", { name: /View more dishes \(2 more\)/i }).getAttribute("href")).toBe("/mon-an?lang=en");
    expect(screen.getByRole("link", { name: /View more selections \(1 more\)/i }).getAttribute("href")).toBe("/tuyen-chon?lang=en");
    expect(screen.getByRole("link", { name: /View more stories \(1 more\)/i }).getAttribute("href")).toBe("/bai-viet?lang=en");

    expect(screen.queryByRole("button", { name: /show fewer|thu gọn/i })).toBeNull();
  });

  it("shows the admin shortcut only for signed-in admins", () => {
    const baseAccount: AccountState = {
      status: "signed-in",
      client: null,
      userId: "u-1",
      isAdmin: false,
      request: async () => null,
      logout: async () => {},
    };

    render(
      <AccountContext.Provider value={baseAccount}>
        <CatalogDiscovery restaurants={[]} />
      </AccountContext.Provider>,
    );
    expect(screen.queryByRole("link", { name: "Quản trị" })).toBeNull();

    cleanup();

    render(
      <AccountContext.Provider value={{ ...baseAccount, isAdmin: true }}>
        <CatalogDiscovery restaurants={[]} />
      </AccountContext.Provider>,
    );
    expect(screen.getByRole("link", { name: "Quản trị" }).getAttribute("href")).toBe("/quan-tri");
  });
});
