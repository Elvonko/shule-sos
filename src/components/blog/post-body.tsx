import type { ReactNode } from "react";
import { isSafeImageUrl } from "@/lib/blog-images";

/**
 * A deliberately small Markdown-ish renderer. It never injects HTML, so an
 * editor cannot put a script tag into the public site. Supported:
 * `##`/`###` headings, paragraphs, `-`/`*` bullets, `1.` lists, `>` quotes,
 * `---` rules, `![alt](url)` images and inline code, **bold** and *italic*.
 */

const IMAGE_LINE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;

function safeImage(src: string): boolean {
  return isSafeImageUrl(src);
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const tokens = text
    .split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|!\[[^\]]*\]\([^)\s]+\))/g)
    .filter(Boolean);

  return tokens.map((token, index) => {
    const key = `${keyPrefix}-${index}`;
    const image = token.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (image) {
      const [, alt, src] = image;
      if (!safeImage(src)) {
        return (
          <span key={key} className="text-sm text-slate-500">
            [image omitted]
          </span>
        );
      }
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={key}
          src={src}
          alt={alt || "Blog illustration"}
          loading="lazy"
          decoding="async"
          className="my-4 inline-block max-w-full rounded-xl border border-slate-200"
        />
      );
    }
    if (token.startsWith("`") && token.endsWith("`")) {
      return (
        <code
          key={key}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.9em] text-slate-800"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith("**") && token.endsWith("**")) {
      return <strong key={key}>{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith("*") && token.endsWith("*")) {
      return <em key={key}>{token.slice(1, -1)}</em>;
    }
    return <span key={key}>{token}</span>;
  });
}

type Block =
  | { type: "h2" | "h3"; text: string }
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "quote"; text: string }
  | { type: "image"; alt: string; src: string }
  | { type: "hr" };

function parseBlocks(body: string): Block[] {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { type: "ul"; items: string[] } | { type: "ol"; items: string[] } | null = null;
  let quote: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ type: "p", text: paragraph.join(" ") });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list) {
      blocks.push(list);
      list = null;
    }
  };
  const flushQuote = () => {
    if (quote.length) {
      blocks.push({ type: "quote", text: quote.join(" ") });
      quote = [];
    }
  };
  const flush = () => {
    flushParagraph();
    flushList();
    flushQuote();
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      flush();
      continue;
    }
    if (/^---+$/.test(trimmed)) {
      flush();
      blocks.push({ type: "hr" });
      continue;
    }
    const image = trimmed.match(IMAGE_LINE);
    if (image) {
      flush();
      blocks.push({ type: "image", alt: image[1], src: image[2] });
      continue;
    }
    if (trimmed.startsWith("### ")) {
      flush();
      blocks.push({ type: "h3", text: trimmed.slice(4) });
      continue;
    }
    if (trimmed.startsWith("## ")) {
      flush();
      blocks.push({ type: "h2", text: trimmed.slice(3) });
      continue;
    }
    if (trimmed.startsWith("> ")) {
      flushParagraph();
      flushList();
      quote.push(trimmed.slice(2));
      continue;
    }
    if (/^[-*]\s+/.test(trimmed)) {
      flushParagraph();
      flushQuote();
      if (!list || list.type !== "ul") {
        flushList();
        list = { type: "ul", items: [] };
      }
      list.items.push(trimmed.replace(/^[-*]\s+/, ""));
      continue;
    }
    if (/^\d+\.\s+/.test(trimmed)) {
      flushParagraph();
      flushQuote();
      if (!list || list.type !== "ol") {
        flushList();
        list = { type: "ol", items: [] };
      }
      list.items.push(trimmed.replace(/^\d+\.\s+/, ""));
      continue;
    }

    flushList();
    flushQuote();
    paragraph.push(trimmed);
  }

  flush();
  return blocks;
}

export function PostBody({ body }: { body: string }) {
  const blocks = parseBlocks(body);

  return (
    <div className="text-[1.02rem]">
      {blocks.map((block, index) => {
        const key = `block-${index}`;
        if (block.type === "h2") {
          return (
            <h2
              key={key}
              className="mt-10 text-2xl font-semibold tracking-tight text-slate-900 text-balance"
            >
              {renderInline(block.text, key)}
            </h2>
          );
        }
        if (block.type === "h3") {
          return (
            <h3 key={key} className="mt-8 text-xl font-semibold tracking-tight text-slate-900">
              {renderInline(block.text, key)}
            </h3>
          );
        }
        if (block.type === "hr") {
          return <hr key={key} className="my-10 border-slate-200" />;
        }
        if (block.type === "image") {
          if (!safeImage(block.src)) {
            return (
              <p key={key} className="mt-5 text-sm text-slate-500">
                [image omitted]
              </p>
            );
          }
          return (
            <figure key={key} className="mt-8">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={block.src}
                alt={block.alt || "Blog illustration"}
                loading="lazy"
                decoding="async"
                className="w-full rounded-xl border border-slate-200 bg-slate-50"
              />
              {block.alt ? (
                <figcaption className="mt-2 text-center text-xs text-slate-500">
                  {block.alt}
                </figcaption>
              ) : null}
            </figure>
          );
        }
        if (block.type === "quote") {
          return (
            <blockquote
              key={key}
              className="mt-6 border-l-4 border-emerald-200 pl-5 text-lg leading-relaxed text-slate-600 italic"
            >
              {renderInline(block.text, key)}
            </blockquote>
          );
        }
        if (block.type === "ul") {
          return (
            <ul key={key} className="mt-5 list-disc space-y-2 pl-6 text-slate-700">
              {block.items.map((item, itemIndex) => (
                <li key={`${key}-${itemIndex}`} className="leading-7 pl-1">
                  {renderInline(item, `${key}-${itemIndex}`)}
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === "ol") {
          return (
            <ol key={key} className="mt-5 list-decimal space-y-2 pl-6 text-slate-700">
              {block.items.map((item, itemIndex) => (
                <li key={`${key}-${itemIndex}`} className="leading-7 pl-1">
                  {renderInline(item, `${key}-${itemIndex}`)}
                </li>
              ))}
            </ol>
          );
        }
        return (
          <p key={key} className="mt-5 leading-8 text-slate-700">
            {renderInline(block.text, key)}
          </p>
        );
      })}
    </div>
  );
}
