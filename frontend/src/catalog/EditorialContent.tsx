import type { CatalogDetailMedia } from "./CatalogDetails";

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
        <header className="article-detail__header">
          <h1>{article.title}</h1>
          {article.summary && (
            <p className="catalog-detail__description">{article.summary}</p>
          )}
        </header>

        {article.media && (
          <figure className="article-detail__media">
            <img src={article.media.src} alt={article.media.alt} />
            <figcaption>{article.media.credit}</figcaption>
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
      <header className="editorial-selection__header">
        <h1>{selection.title}</h1>
        {selection.introduction && (
          <p className="catalog-detail__description">{selection.introduction}</p>
        )}
      </header>

      {selection.media && <figure className="article-detail__media">
        <img src={selection.media.src} alt={selection.media.alt} />
        <figcaption>{selection.media.credit}</figcaption>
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
