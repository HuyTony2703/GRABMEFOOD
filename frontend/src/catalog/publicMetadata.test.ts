import { expect, it } from "vitest";
import { publicMetadata } from "./publicMetadata";

it("escapes content and derives canonical from configured origin, not request host", () => {
  const head = publicMetadata({
    origin: "https://grabmefood.example", path: "/quan/r", locale: "en",
    title: 'Place "<demo>"', description: "</script><script>alert(1)</script>",
    status: 200,
  });
  expect(head).toContain("Place &quot;&lt;demo&gt;&quot;");
  expect(head).not.toContain("<script>");
  expect(head).toContain('href="https://grabmefood.example/quan/r?lang=en"');
  expect(head).toContain('property="og:title"');
  expect(head).not.toContain("og:image");
});

it("does not index missing or unavailable pages", () => {
  expect(publicMetadata({
    path: "/missing", locale: "vi", title: "Không tìm thấy", description: "",
    status: 404,
  })).toContain('content="noindex, nofollow"');
});

it("emits absolute preview image and alt only for an owned public asset", () => {
  const head = publicMetadata({ origin: "https://guide.example", path: "/quan/r",
    locale: "en", title: "Place", description: "Demo", status: 200,
    image: { src: "/assets/rice.png", alt: "Illustrated rice", credit: "GrabMeFood" } });
  expect(head).toContain('property="og:image" content="https://guide.example/assets/rice.png"');
  expect(head).toContain('property="og:image:alt" content="Illustrated rice"');
});
