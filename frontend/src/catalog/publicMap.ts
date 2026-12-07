// Direct links only; no API key, paid map service or third-party redirect.
export function safeGoogleMapsLink(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return undefined;
    const direct = (url.hostname === "www.google.com" || url.hostname === "google.com")
      && /^\/maps(?:\/|$)/.test(url.pathname);
    const maps = url.hostname === "maps.google.com";
    return direct || maps ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function publicMapEmbed(link: string | null | undefined, latitude?: number | null,
  longitude?: number | null): string | undefined {
  if (!safeGoogleMapsLink(link) || typeof latitude !== "number" || typeof longitude !== "number"
    || !Number.isFinite(latitude) || !Number.isFinite(longitude)
    || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return undefined;
  return `https://www.google.com/maps?${new URLSearchParams({
    q: `${latitude},${longitude}`, z: "17", output: "embed",
  })}`;
}
