import { expect, it } from "vitest";
import { publicMedia } from "./publicMedia";
it("registered upload keys resolve only under configured Supabase public Catalog storage", () => {
  const key = "catalog/98000000-0000-0000-0000-000000000005.png";
  expect(publicMedia(key, "en", "https://example.supabase.co")?.src)
    .toBe("https://example.supabase.co/storage/v1/object/public/gmf-public/" + key);
  expect(publicMedia(key, "vi")).toBeUndefined();
  expect(publicMedia("catalog/../../private", "vi", "https://example.supabase.co")).toBeUndefined();
  expect(publicMedia(key, "vi", "https://unapproved.example")).toBeUndefined();
  expect(publicMedia(key, "vi", "http://example.supabase.co")).toBeUndefined();
});

it("uses only owned assets and labels them as illustrations", () => {
  expect(publicMedia("pho", "vi")?.src).toBe("/assets/pho.png");
  expect(publicMedia("rice", "en")?.credit).toContain("Not a photo");
  expect(publicMedia("https://unapproved.test/photo.jpg", "vi")).toBeUndefined();
  expect(publicMedia("__proto__", "en")).toBeUndefined();
});
