export interface PublicMedia {
  src: string;
  alt: string;
  credit: string;
}

const assets: Record<string, { name: { vi: string; en: string }; file: string }> = {
  pho: { file: "pho.png", name: { vi: "Tô phở bò minh họa", en: "Illustrated bowl of beef pho" } },
  rice: { file: "rice.png", name: { vi: "Đĩa cơm tấm minh họa", en: "Illustrated broken rice plate" } },
  banhmi: { file: "banhmi.jpg", name: { vi: "Ổ bánh mì thịt nướng minh họa", en: "Illustrated Vietnamese banh mi" } },
  banhxeo: { file: "banhxeo.jpg", name: { vi: "Đĩa bánh xèo giòn minh họa", en: "Illustrated Vietnamese crispy pancake" } },
  bunthitnuong: { file: "bunthitnuong.jpg", name: { vi: "Tô bún thịt nướng minh họa", en: "Illustrated grilled pork vermicelli" } },
  caphe: { file: "caphe.jpg", name: { vi: "Ly cà phê sữa đá minh họa", en: "Illustrated Vietnamese iced milk coffee" } },
  che: { file: "che.jpg", name: { vi: "Chén chè truyền thống minh họa", en: "Illustrated Vietnamese sweet dessert soup" } },
  goicuon: { file: "goicuon.jpg", name: { vi: "Đĩa gỏi cuốn tôm thịt minh họa", en: "Illustrated fresh spring rolls" } },
  hutieu: { file: "hutieu.jpg", name: { vi: "Tô hủ tiếu nước trong minh họa", en: "Illustrated clear-broth hu tieu" } },
  lau: { file: "lau.jpg", name: { vi: "Nồi lẩu ấm nóng minh họa", en: "Illustrated Vietnamese hot pot" } },
  saigon: { file: "saigon.jpg", name: { vi: "Ẩm thực đường phố TP.HCM minh họa", en: "Illustrated Ho Chi Minh City street food" } },
  bunbo: { file: "bunbo.jpg", name: { vi: "Tô bún bò Huế minh họa", en: "Illustrated Hue beef noodle soup" } },
  banhcuon: { file: "banhcuon.jpg", name: { vi: "Đĩa bánh cuốn nóng minh họa", en: "Illustrated steamed rice rolls" } },
  comga: { file: "comga.jpg", name: { vi: "Đĩa cơm gà minh họa", en: "Illustrated chicken rice plate" } },
  miquang: { file: "miquang.jpg", name: { vi: "Tô mì Quảng minh họa", en: "Illustrated Quang-style noodles" } },
  bundaumamtom: { file: "bundaumamtom.jpg", name: { vi: "Mẹt bún đậu mắm tôm minh họa", en: "Illustrated tofu & shrimp paste platter" } },
  chao: { file: "chao.jpg", name: { vi: "Tô cháo nóng minh họa", en: "Illustrated Vietnamese congee" } },
  oc: { file: "oc.jpg", name: { vi: "Đĩa ốc xào Sài Gòn minh họa", en: "Illustrated Saigon stir-fried snails" } },
  sinhto: { file: "sinhto.jpg", name: { vi: "Ly sinh tố bơ minh họa", en: "Illustrated avocado smoothie" } },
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
