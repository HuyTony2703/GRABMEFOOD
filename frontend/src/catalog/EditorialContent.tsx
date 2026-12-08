import type { CatalogDetailMedia } from "./CatalogDetails";
import type { Locale } from "./catalogPage";

export const termsParagraphs: Record<Locale, readonly string[]> = {
  vi: [
    "Tên, vị trí, mô tả, món và giá trong cẩm nang chỉ mang tính tham khảo.",
    "Bộ sưu tập và hộp thông báo gắn với tài khoản. Tùy chọn hiển thị và thông báo lưu trên trình duyệt này.",
  ],
  en: [
    "Restaurant names, locations, descriptions, dishes, and prices in this guide are for reference.",
    "Collections and the notification inbox belong to your account. Display and notification preferences are stored in this browser.",
  ],
};

export interface ArticleDetailData {
  title: string;
  summary?: string;
  paragraphs: readonly string[];
  media?: CatalogDetailMedia;
}

export function ArticleDetail({ article }: { article: ArticleDetailData }) {
  const paragraphs = article.paragraphs.filter((paragraph) => paragraph.trim().length > 0);

  return (
    <main className="catalog-detail article-detail">
      <article>
        <header className="article-detail__header page-banner">
          <h1>{article.title}</h1>
          {article.summary && (
            <p className="catalog-detail__description">{article.summary}</p>
          )}
        </header>

        {article.media && (
          <figure className="article-detail__media">
            <img src={article.media.src} alt={article.media.alt} />
            <figcaption className="sr-only">{article.media.credit}</figcaption>
          </figure>
        )}

        {paragraphs.length > 0 && (
          <div className="article-detail__body">
            {paragraphs.map((paragraph, index) => (
              <p key={`${index}-${paragraph}`}>{paragraph}</p>
            ))}
          </div>
        )}
      </article>
    </main>
  );
}

export interface EditorialSelectionData {
  media?: CatalogDetailMedia;
  title: string;
  introduction?: string;
  items: readonly {
    id: string;
    title: string;
    description?: string;
    href: string;
  }[];
}

export function EditorialSelection({
  selection,
}: {
  selection: EditorialSelectionData;
}) {
  return (
    <main className="catalog-detail editorial-selection">
      <header className="editorial-selection__header page-banner">
        <h1>{selection.title}</h1>
        {selection.introduction && (
          <p className="catalog-detail__description">{selection.introduction}</p>
        )}
      </header>

      {selection.media && <figure className="article-detail__media">
        <img src={selection.media.src} alt={selection.media.alt} />
        <figcaption className="sr-only">{selection.media.credit}</figcaption>
      </figure>}

      {selection.items.length > 0 && (
        <ol className="editorial-selection__list">
          {selection.items.map((item) => (
            <li key={item.id}>
              <h2>
                <a href={item.href}>{item.title}</a>
              </h2>
              {item.description && (
                <p className="editorial-selection__description">
                  {item.description}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
