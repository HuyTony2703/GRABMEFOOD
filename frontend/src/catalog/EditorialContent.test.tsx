import { cleanup, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { ArticleDetail, EditorialSelection } from "./EditorialContent";

afterEach(cleanup);

const article = {
  title: "Câu chuyện thử nghiệm",
  summary: "Dẫn nhập thử nghiệm.",
  paragraphs: ["Đoạn thứ nhất.", "Đoạn thứ hai."],
};

describe("ArticleDetail", () => {
  it("renders title, summary, and paragraphs in their supplied order", () => {
    render(<ArticleDetail article={article} />);

    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Câu chuyện thử nghiệm" }))
      .toBeTruthy();
    expect(screen.getByText("Dẫn nhập thử nghiệm.")).toBeTruthy();

    const body = document.querySelector(".article-detail__body");
    expect(body).not.toBeNull();
    expect(within(body as HTMLElement).getAllByText(/Đoạn thứ/).map((node) => node.textContent))
      .toEqual(["Đoạn thứ nhất.", "Đoạn thứ hai."]);
  });

  it("renders media alternative text and visible provenance when supplied", () => {
    render(
      <ArticleDetail
        article={{
          ...article,
          media: {
            src: "/test-only/article.jpg",
            alt: "Ảnh minh họa bài viết",
            credit: "Nguồn minh họa thử nghiệm",
          },
        }}
      />,
    );

    expect(screen.getByRole("img", { name: "Ảnh minh họa bài viết" })).toBeTruthy();
    expect(screen.getByText("Nguồn minh họa thử nghiệm")).toBeTruthy();
  });

  it("omits media and the body container when optional content is absent", () => {
    render(<ArticleDetail article={{ title: "Bài chưa có nội dung", paragraphs: [] }} />);

    expect(screen.queryByRole("img")).toBeNull();
    expect(document.querySelector("figure")).toBeNull();
    expect(document.querySelector(".article-detail__body")).toBeNull();
  });

  it("omits the body container when all supplied paragraphs are whitespace", () => {
    render(
      <ArticleDetail
        article={{
          title: "Bài chỉ có khoảng trắng",
          paragraphs: ["", " \t\n "],
        }}
      />,
    );

    expect(document.querySelector(".article-detail__body")).toBeNull();
  });

  it("omits whitespace paragraphs between visible article paragraphs", () => {
    render(
      <ArticleDetail
        article={{
          title: "Bài có khoảng trắng xen kẽ",
          paragraphs: ["Đoạn đầu.", " \t ", "Đoạn cuối."],
        }}
      />,
    );

    const paragraphs = document.querySelectorAll(".article-detail__body > p");
    expect(Array.from(paragraphs, (paragraph) => paragraph.textContent))
      .toEqual(["Đoạn đầu.", "Đoạn cuối."]);
  });

  it("renders markup-like body text as escaped text, not HTML", () => {
    const bodyText = "<script>alert('test')</script>";
    const html = renderToStaticMarkup(
      <ArticleDetail article={{ title: "Nội dung", paragraphs: [bodyText] }} />,
    );

    expect(html).toContain("&lt;script&gt;alert(&#x27;test&#x27;)&lt;/script&gt;");
    expect(html).not.toContain("<script>");
  });

  it("preserves long supplied title, summary, and paragraph text", () => {
    const longTitle = "Tiêu đề dài ".repeat(18);
    const longSummary = "Tóm tắt dài ".repeat(20);
    const longParagraph = "Nội dung dài ".repeat(80);
    render(
      <ArticleDetail
        article={{
          title: longTitle,
          summary: longSummary,
          paragraphs: [longParagraph],
        }}
      />,
    );

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(longTitle);
    expect(document.querySelector(".catalog-detail__description")?.textContent)
      .toBe(longSummary);
    expect(document.querySelector(".article-detail__body p")?.textContent)
      .toBe(longParagraph);
  });

  it("includes article content in server-rendered HTML", () => {
    const html = renderToStaticMarkup(<ArticleDetail article={article} />);

    expect(html).toContain("<h1>Câu chuyện thử nghiệm</h1>");
    expect(html).toContain("<p>Đoạn thứ nhất.</p>");
    expect(html).toContain("<p>Đoạn thứ hai.</p>");
  });
});

const selection = {
  title: "Tuyển chọn thử nghiệm",
  introduction: "Lời dẫn thử nghiệm.",
  items: [
    {
      id: "selection-item-1",
      title: "Mục thứ nhất",
      description: "Mô tả mục thứ nhất.",
      href: "/test/selection-item-1",
    },
    {
      id: "selection-item-2",
      title: "Mục thứ hai",
      href: "/test/selection-item-2",
    },
  ],
};

describe("EditorialSelection", () => {
  it("preserves supplied item order and exact destinations", () => {
    render(<EditorialSelection selection={selection} />);

    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Tuyển chọn thử nghiệm" }))
      .toBeTruthy();
    expect(screen.getByText("Lời dẫn thử nghiệm.")).toBeTruthy();

    const list = screen.getByRole("list");
    expect(within(list).getAllByRole("link").map((link) => ({
      name: link.textContent,
      href: link.getAttribute("href"),
    }))).toEqual([
      { name: "Mục thứ nhất", href: "/test/selection-item-1" },
      { name: "Mục thứ hai", href: "/test/selection-item-2" },
    ]);
  });

  it("renders optional item descriptions and omits missing descriptions", () => {
    render(<EditorialSelection selection={selection} />);

    expect(screen.getByText("Mô tả mục thứ nhất.")).toBeTruthy();
    expect(screen.getByText("Mục thứ hai").parentElement?.textContent)
      .toBe("Mục thứ hai");
  });

  it("omits the ordered list when no selection items are supplied", () => {
    render(
      <EditorialSelection
        selection={{ title: "Tuyển chọn trống", items: [] }}
      />,
    );

    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByRole("listitem")).toBeNull();
  });

  it("preserves long supplied title and item description", () => {
    const longTitle = "Tuyển chọn dài ".repeat(16);
    const longDescription = "Mô tả dài ".repeat(45);
    render(
      <EditorialSelection
        selection={{
          title: longTitle,
          items: [
            {
              id: "long-item",
              title: "Mục dài",
              description: longDescription,
              href: "/test/long-item",
            },
          ],
        }}
      />,
    );

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(longTitle);
    expect(document.querySelector(".editorial-selection__description")?.textContent)
      .toBe(longDescription);
  });

  it("includes selection content in server-rendered HTML", () => {
    const html = renderToStaticMarkup(<EditorialSelection selection={selection} />);

    expect(html).toContain("<h1>Tuyển chọn thử nghiệm</h1>");
    expect(html).toContain('href="/test/selection-item-1"');
    expect(html).toContain('href="/test/selection-item-2"');
  });
});
