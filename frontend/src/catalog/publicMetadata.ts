const escape = (value: string) => value.replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]!));

export function publicMetadata({ origin, path, locale, title, description, status, image }: {
  origin?: string; path: string; locale: "vi" | "en";
  title: string; description: string; status: number;
  image?: { src: string; alt: string; credit: string };
}) {
  const tags = [
    `<title>${escape(title)} · GrabMeFood</title>`,
    `<meta name="description" content="${escape(description)}">`,
    `<meta property="og:title" content="${escape(title)}">`,
    `<meta property="og:description" content="${escape(description)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:locale" content="${locale === "en" ? "en_US" : "vi_VN"}">`,
  ];
  if (status !== 200) tags.push('<meta name="robots" content="noindex, nofollow">');
  if (origin && status === 200) {
    const base = new URL(origin);
    if (!["https:", "http:"].includes(base.protocol) || base.username || base.password) {
      throw new Error("Invalid public site origin");
    }
    const canonical = new URL(path, base.origin);
    if (canonical.origin !== base.origin) throw new Error("Invalid canonical path");
    canonical.search = locale === "en" ? "?lang=en" : "";
    tags.push(`<link rel="canonical" href="${escape(canonical.href)}">`,
      `<meta property="og:url" content="${escape(canonical.href)}">`);
    if (image && /^\/assets\/(?:pho|rice)\.png$/.test(image.src)) {
      tags.push(`<meta property="og:image" content="${escape(new URL(image.src, base.origin).href)}">`,
        `<meta property="og:image:alt" content="${escape(image.alt)}">`,
        `<meta property="og:image:width" content="1200">`,
        `<meta property="og:image:height" content="900">`,
        `<meta name="twitter:card" content="summary_large_image">`);
    }
  }
  return tags.join("\n");
}
