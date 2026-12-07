export interface PublicMedia {
  src: string;
  alt: string;
  credit: string;
}

const assets: Record<string, { name: { vi: string; en: string }; file: string }> = {
  pho: { file: "pho.png", name: { vi: "Tô phở bò minh họa", en: "Illustrated bowl of beef pho" } },
  rice: { file: "rice.png", name: { vi: "Đĩa cơm tấm minh họa", en: "Illustrated broken rice plate" } },
};

export function publicMedia(key: string | null | undefined, locale: "vi" | "en", storageOrigin?: string): PublicMedia | undefined {
  if (key && /^catalog\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg)$/.test(key)) {
    try {
      const origin = new URL(storageOrigin ?? "");
      const cloud = origin.protocol === "https:" && /^[a-z0-9]+\.supabase\.co$/.test(origin.hostname);
      const local = origin.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
      if ((!cloud && !local) || origin.username || origin.password || origin.search || origin.hash
        || origin.pathname !== "/") return undefined;
      return {
        src: `${origin.origin}/storage/v1/object/public/gmf-public/${key}`,
        alt: locale === "en" ? "Demo Catalog image" : "Ảnh nội dung Catalog demo",
        credit: locale === "en" ? "Admin-provided demo image · Not verified as a photo of this place or its food."
          : "Ảnh demo do quản trị cung cấp · Chưa xác minh là ảnh thực tế của quán hoặc món.",
      };
    } catch { return undefined; }
  }
  const asset = key && Object.hasOwn(assets, key) ? assets[key] : undefined;
  return asset ? {
    src: `/assets/${asset.file}`, alt: asset.name[locale],
    credit: locale === "en"
      ? "GrabMeFood illustration · Not a photo of this restaurant or its food."
      : "Minh họa GrabMeFood · Không phải ảnh thực tế của quán hoặc món tại quán.",
  } : undefined;
}
