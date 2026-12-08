import { expect, it } from "vitest";
import { load } from "./entry-server";

it("loads public tables instead of the retired Catalog server", async () => {
  const request: typeof fetch = async input => {
    const url = new URL(String(input));
    expect(url.host).toBe("example.supabase.co");
    const table = url.pathname.split("/").at(-1);
    return Response.json(table === "restaurants" ? [{
      id: "r", name_vi: "Quán demo", name_en: "Demo place",
      description_vi: "", description_en: "", address: "Demo",
    }] : []);
  };
  const result = await load("/", "?lang=en", {
    url: "https://example.supabase.co", key: "publishable", request,
  });
  expect(result.status).toBe(200);
  expect(result.markup).toContain("Demo place");
  expect(result.head).toContain('property="og:title"');
});

it("does not invent a map for a demo restaurant without a verified location", async () => {
  const request: typeof fetch = async input => Response.json(
    String(input).includes("/restaurants?") ? [{
      id: "r", name_vi: "Demo", name_en: "Demo", description_vi: "",
      description_en: "", address: "Demo", map_url: null,
    }] : []);
  const result = await load("/quan/r", "?lang=en", {
    url: "https://example.supabase.co", key: "publishable", request,
  });
  expect(result.markup).toContain("No verified map location");
  expect(result.markup).not.toContain("<iframe");
});

it("returns 503 when Data API is unavailable, without fallback fixtures", async () => {
  const request: typeof fetch = async () => new Response(null, { status: 503 });
  const result = await load("/", "", { url: "https://example.supabase.co", key: "publishable", request });
  expect(result.status).toBe(503);
});

it("renders an article route from public Data API with localized metadata", async () => {
  const request: typeof fetch = async input => Response.json(
    String(input).includes("/articles?") ? [{
      id: "article", slug: "demo", title_vi: "Bài demo", title_en: "Demo story",
      body_vi: "Nội dung demo", body_en: "Public demo body",
    }] : []);
  const result = await load("/bai-viet/demo", "?lang=en", {
    url: "https://example.supabase.co", key: "publishable", request,
  });
  expect(result.status).toBe(200);
  expect(result.markup).toContain("Public demo body");
  expect(result.head).toContain("Demo story");
});

it("returns 404 for an article not returned by public RLS", async () => {
  const request: typeof fetch = async () => Response.json([]);
  expect((await load("/bai-viet/hidden", "", {
    url: "https://example.supabase.co", key: "publishable", request,
  })).status).toBe(404);
});

it("renders selection items only when the referenced public target exists", async () => {
  const request: typeof fetch = async input => {
    const table = new URL(String(input)).pathname.split("/").at(-1);
    return Response.json(table === "editorial_selections" ? [{
      id: "s", slug: "demo", title_vi: "Tuyển chọn", title_en: "Selection",
      description_vi: "", description_en: "",
    }] : table === "selection_items" ? [
      { selection_id: "s", item_kind: "restaurant", item_id: "r", position: 1 },
      { selection_id: "s", item_kind: "restaurant", item_id: "hidden", position: 2 },
    ] : table === "restaurants" ? [{
      id: "r", name_vi: "Quán public", name_en: "Public place",
      description_vi: "", description_en: "", address: "Demo",
    }] : []);
  };
  const result = await load("/tuyen-chon/demo", "?lang=en", {
    url: "https://example.supabase.co", key: "publishable", request,
  });
  expect(result.status).toBe(200);
  expect(result.markup).toContain("Public place");
  expect(result.markup).not.toContain("/quan/hidden");
});

it("renders a public selection index with reachable localized detail links", async () => {
  const request: typeof fetch = async input => Response.json(
    String(input).includes("/editorial_selections?") ? [{
      id: "s", slug: "demo", title_vi: "Tuyển chọn demo", title_en: "Demo selection",
      description_vi: "", description_en: "",
    }] : []);
  const result = await load("/tuyen-chon", "?lang=en", {
    url: "https://example.supabase.co", key: "publishable", request,
  });
  expect(result.status).toBe(200);
  expect(result.markup).toContain('/tuyen-chon/demo?lang=en');
});

it("always emits a non-empty description for a public dish with no description", async () => {
  const request: typeof fetch = async input => {
    const table = new URL(String(input)).pathname.split("/").at(-1);
    return Response.json(table === "restaurants" ? [{
      id: "r", name_vi: "Quán", name_en: "Place", description_vi: "", description_en: "", address: "Demo",
    }] : table === "dishes" ? [{
      id: "d", restaurant_id: "r", name_vi: "Món", name_en: "Dish",
      description_vi: "", description_en: "", price_vnd: 1,
    }] : []);
  };
  const result = await load("/quan/r/mon/d", "?lang=en", {
    url: "https://example.supabase.co", key: "publishable", request,
  });
  expect(result.status).toBe(200);
  const match = /<meta name="description" content="([^"]*)"/.exec(result.head);
  expect(match?.[1]?.trim().length).toBeGreaterThan(0);
});

it("emits canonical from configured origin, not request input", async () => {
  const request: typeof fetch = async () => Response.json([]);
  const result = await load("/", "?lang=en", {
    url: "https://example.supabase.co", key: "publishable", request,
    siteOrigin: "https://guide.example",
  });
  expect(result.head).toContain('href="https://guide.example/?lang=en"');
});

it("does not keep a deleted restaurant payload between SSR requests", async () => {
  let deleted = false;
  const request: typeof fetch = async input => Response.json(
    !deleted && String(input).includes("/restaurants?") ? [{
      id: "r", name_vi: "Fixture đã xóa", name_en: "Deleted fixture",
      description_vi: "", description_en: "", address: "Demo",
    }] : []);
  const config = { url: "https://example.supabase.co", key: "publishable", request };
  expect((await load("/quan/r", "", config)).status).toBe(200);
  deleted = true;
  const result = await load("/quan/r", "", config);
  expect(result.status).toBe(404);
  expect(result.markup).not.toContain("Fixture đã xóa");
});

it("loads /quan and /mon-an SSR pages with localized titles, canonical links, and 503 on upstream failure", async () => {
  const request: typeof fetch = async input => {
    const table = new URL(String(input)).pathname.split("/").at(-1);
    return Response.json(table === "restaurants" ? [{
      id: "r1", name_vi: "Quán Một", name_en: "Place One",
      description_vi: "", description_en: "", address: "Demo",
    }] : table === "dishes" ? [{
      id: "d1", restaurant_id: "r1", name_vi: "Món Một", name_en: "Dish One",
      description_vi: "", description_en: "", price_vnd: 20000,
    }] : []);
  };
  const restaurantsPage = await load("/quan", "?lang=en", {
    url: "https://example.supabase.co", key: "publishable", request, siteOrigin: "https://guide.example",
  });
  expect(restaurantsPage.status).toBe(200);
  expect(restaurantsPage.head).toContain("<title>All restaurants · GrabMeFood</title>");
  expect(restaurantsPage.head).toContain('href="https://guide.example/quan?lang=en"');
  expect(restaurantsPage.markup).toContain("Place One");

  const dishesPage = await load("/mon-an", "?lang=en", {
    url: "https://example.supabase.co", key: "publishable", request, siteOrigin: "https://guide.example",
  });
  expect(dishesPage.status).toBe(200);
  expect(dishesPage.head).toContain("<title>All dishes · GrabMeFood</title>");
  expect(dishesPage.head).toContain('href="https://guide.example/mon-an?lang=en"');
  expect(dishesPage.markup).toContain("Dish One");

  const failRequest: typeof fetch = async () => new Response(null, { status: 503 });
  expect((await load("/quan", "", { url: "https://example.supabase.co", key: "publishable", request: failRequest })).status).toBe(503);
  expect((await load("/mon-an", "", { url: "https://example.supabase.co", key: "publishable", request: failRequest })).status).toBe(503);
});
