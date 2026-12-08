import { useEffect, useState } from "react";
import { SiteIcon } from "../SiteIcon";
import { catalogHref, type Locale } from "./catalogPage";

const slides = [
  {
    image: "/assets/saigon.jpg",
    topic: { vi: "Từ UIT đến từng góc phố", en: "From UIT to the city streets" },
    description: {
      vi: "Từ bữa trưa quanh Làng Đại học đến món ăn khuya trong phố, tìm quán theo món bạn đang thèm.",
      en: "From lunch near University Village to a late-night bite downtown, find a place for whatever you’re craving.",
    },
    cta: { vi: "Tìm quán gần bạn", en: "Find nearby restaurants" },
    path: "#explore",
  },
  {
    image: "/assets/pho.png",
    topic: { vi: "Những món đáng thử", en: "Dishes worth trying" },
    description: {
      vi: "Bắt đầu với một tô phở nóng và tìm thêm món hợp khẩu vị trong các danh sách tuyển chọn.",
      en: "Start with a steaming bowl of pho and find more dishes to suit your tastes in our curated lists.",
    },
    cta: { vi: "Xem tuyển chọn", en: "Browse selections" },
    path: "/tuyen-chon",
  },
  {
    image: "/assets/banhxeo.jpg",
    topic: { vi: "Chuyện món ngon thành phố", en: "Stories behind city favorites" },
    description: {
      vi: "Từ chiếc bánh xèo giòn đến bữa ăn bên vỉa hè, đọc những câu chuyện về món ngon thân quen.",
      en: "From crisp bánh xèo to sidewalk meals, read the stories behind familiar Vietnamese favorites.",
    },
    cta: { vi: "Đọc câu chuyện", en: "Read food stories" },
    path: "/bai-viet",
  },
];

export function DiscoveryHero({ locale }: { locale: Locale }) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const slide = slides[index];
  const advance = () => setIndex(value => (value + 1) % slides.length);
  useEffect(() => {
    if (paused) return;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let timer: number | undefined;
    const sync = () => {
      window.clearInterval(timer);
      if (!reducedMotion?.matches) timer = window.setInterval(advance, 5000);
    };
    sync();
    reducedMotion?.addEventListener("change", sync);
    return () => {
      window.clearInterval(timer);
      reducedMotion?.removeEventListener("change", sync);
    };
  }, [paused]);
  return <section className="hero-slider" aria-label={text("Khám phá ẩm thực", "Food discovery")}
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <div className="hero-slider__images" aria-hidden="true">
      {slides.map(({ image }, position) => <img key={image} src={image} alt=""
        className={position === index ? "hero-slider__image--active" : undefined}
        fetchPriority={position === 0 ? "high" : "low"} />)}
    </div>
    <div className="hero-slider__inner">
      <div className="discovery__intro">
        <h1>{text("Tìm quán ăn theo cách của bạn", "Find your next place to eat")}</h1>
        <div aria-live={paused ? "polite" : "off"}>
          <p className="discovery__location">{slide.topic[locale]}</p>
          <p className="discovery__description">{slide.description[locale]}</p>
        </div>
        <a className="editorial-cta" href={slide.path === "#explore" ? slide.path : catalogHref(slide.path, locale)}>
          {slide.cta[locale]} <SiteIcon name="arrow" />
        </a>
      </div>
      <div className="hero-slider__controls">
        <div className="hero-slider__dots" role="group" aria-label={text("Chọn slide", "Choose slide")}>
          {slides.map(({ topic }, position) => <button key={topic.vi} type="button" className="hero-slider__dot"
            aria-label={topic[locale]} aria-current={index === position ? "true" : undefined}
            onClick={() => setIndex(position)} />)}
        </div>
      </div>
      <p className="sr-only">{text("Ảnh minh họa", "Illustrative image")}</p>
    </div>
    <button type="button" className="hero-slider__arrow"
      aria-label={text("Slide tiếp theo", "Next slide")} onClick={advance}><SiteIcon name="right" /></button>
  </section>;
}
