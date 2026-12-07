import { expect, it } from "vitest";
import { safeGoogleMapsLink, publicMapEmbed } from "./publicMap";

it("accepts only direct HTTPS Google Maps destinations", () => {
  expect(safeGoogleMapsLink("https://www.google.com/maps/place/Demo")).toBe(
    "https://www.google.com/maps/place/Demo");
  expect(safeGoogleMapsLink("https://maps.google.com/?q=Demo")).toBe(
    "https://maps.google.com/?q=Demo");
});

it("embeds verified coordinates only when paired with a safe map destination", () => {
  expect(publicMapEmbed("https://www.google.com/maps/place/Demo", 10.87, 106.79))
    .toBe("https://www.google.com/maps?q=10.87%2C106.79&z=17&output=embed");
  expect(publicMapEmbed(undefined, 10.87, 106.79)).toBeUndefined();
  expect(publicMapEmbed("https://www.google.com/maps/place/Demo", null, null)).toBeUndefined();
  expect(publicMapEmbed("https://www.google.com/maps/place/Demo", 100, 106)).toBeUndefined();
});

it("rejects script, redirect, credential and lookalike URLs", () => {
  for (const value of [null, "", "javascript:alert(1)", "http://www.google.com/maps",
    "https://www.google.com.evil.test/maps", "https://user@www.google.com/maps",
    "https://www.google.com/url?q=https://evil.test", "https://evil.test/maps"]) {
    expect(safeGoogleMapsLink(value)).toBeUndefined();
  }
});
