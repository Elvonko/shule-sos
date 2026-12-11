"use client";

import { useActionState, useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { BLOG_CATEGORIES, slugify } from "@/lib/blog";
import { uploadBlogImageAction } from "@/app/(app)/admin/blog/actions";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";

type InitialPost = {
  id: string;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  body: string;
  status: string;
  coverImageUrl?: string | null;
  coverImageAlt?: string | null;
};

export function BlogPostForm({
  action,
  initial,
  mode,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  initial?: InitialPost;
  mode: "create" | "edit";
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    EMPTY_FORM_STATE,
  );
  const [title, setTitle] = useState(initial?.title ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(initial?.slug));
  const [excerpt, setExcerpt] = useState(initial?.excerpt ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [coverUrl, setCoverUrl] = useState(initial?.coverImageUrl ?? "");
  const [coverAlt, setCoverAlt] = useState(initial?.coverImageAlt ?? "");
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingBody, setUploadingBody] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const bodyInput = useRef<HTMLTextAreaElement>(null);
  const bodyFileInput = useRef<HTMLInputElement>(null);

  const error = (name: string) => state.fieldErrors?.[name]?.[0];

  function onTitleChange(value: string) {
    setTitle(value);
    if (!slugTouched) setSlug(slugify(value));
  }

  async function uploadImage(file: File): Promise<string | null> {
    const data = new FormData();
    data.set("image", file);
    const result = await uploadBlogImageAction(data);
    if (!result.ok) {
      setUploadError(result.error);
      return null;
    }
    setUploadError(null);
    return result.url;
  }

  async function onCoverPicked(file: File | undefined) {
    if (!file) return;
    setUploadingCover(true);
    try {
      const url = await uploadImage(file);
      if (url) setCoverUrl(url);
    } finally {
      setUploadingCover(false);
      if (coverInput.current) coverInput.current.value = "";
    }
  }

  function insertImageMarkdown(url: string, fileName: string) {
    const alt =
      fileName
        .replace(/\.[^.]+$/, "")
        .replace(/[[\]()]/g, "")
        .trim()
        .slice(0, 120) || "Blog illustration";
    const snippet = `\n\n![${alt}](${url})\n\n`;
    const field = bodyInput.current;
    if (!field) {
      setBody((current) => `${current}${snippet}`);
      return;
    }
    const start = field.selectionStart ?? body.length;
    const end = field.selectionEnd ?? start;
    setBody(`${body.slice(0, start)}${snippet}${body.slice(end)}`);
    requestAnimationFrame(() => {
      field.focus();
      const cursor = start + snippet.length;
      field.setSelectionRange(cursor, cursor);
    });
  }

  async function onBodyImagePicked(file: File | undefined) {
    if (!file) return;
    setUploadingBody(true);
    try {
      const url = await uploadImage(file);
      if (url) insertImageMarkdown(url, file.name);
    } finally {
      setUploadingBody(false);
      if (bodyFileInput.current) bodyFileInput.current.value = "";
    }
  }

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {initial ? <input type="hidden" name="postId" value={initial.id} /> : null}
      <input type="hidden" name="coverImageUrl" value={coverUrl} />

      {state.error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {state.error}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <label className="label" htmlFor="title">
            Title
          </label>
          <input
            className="input"
            id="title"
            name="title"
            value={title}
            onChange={(event) => onTitleChange(event.target.value)}
            required
            maxLength={140}
            placeholder="e.g. How to close the term without a fee queue"
          />
          {error("title") ? <p className="field-error">{error("title")}</p> : null}
        </div>

        <div>
          <label className="label" htmlFor="category">
            Category
          </label>
          <select
            className="input"
            id="category"
            name="category"
            defaultValue={initial?.category ?? BLOG_CATEGORIES[0]}
          >
            {BLOG_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          {error("category") ? <p className="field-error">{error("category")}</p> : null}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <label className="label" htmlFor="slug">
            URL slug
          </label>
          <div className="flex items-center gap-2">
            <span className="shrink-0 font-mono text-xs text-slate-500">/blog/</span>
            <input
              className="input font-mono text-xs"
              id="slug"
              name="slug"
              value={slug}
              onChange={(event) => {
                setSlugTouched(true);
                setSlug(event.target.value);
              }}
              maxLength={140}
              placeholder="auto-from-title"
              pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            />
          </div>
          {error("slug") ? <p className="field-error">{error("slug")}</p> : null}
          <p className="hint">
            Leave it as generated, or type lowercase words separated by hyphens. Duplicates get a
            number appended.
          </p>
        </div>

        <div>
          <label className="label" htmlFor="status">
            Status
          </label>
          <select
            className="input"
            id="status"
            name="status"
            defaultValue={initial?.status ?? "DRAFT"}
          >
            <option value="DRAFT">Draft — only staff can see it</option>
            <option value="PUBLISHED">Published — live on the public site</option>
          </select>
          {error("status") ? <p className="field-error">{error("status")}</p> : null}
        </div>
      </div>

      <div>
        <div className="flex items-end justify-between gap-3">
          <label className="label mb-0" htmlFor="excerpt">
            Excerpt
          </label>
          <span className="text-xs text-slate-400">{excerpt.length}/240</span>
        </div>
        <textarea
          className="input mt-1.5 min-h-20"
          id="excerpt"
          name="excerpt"
          value={excerpt}
          onChange={(event) => setExcerpt(event.target.value)}
          required
          maxLength={240}
          placeholder="One or two sentences shown on the blog index and in search results."
        />
        {error("excerpt") ? <p className="field-error">{error("excerpt")}</p> : null}
      </div>

      <div>
        <span className="label">Cover image</span>
        <input
          ref={coverInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          onChange={(event) => onCoverPicked(event.target.files?.[0])}
        />

        {coverUrl ? (
          <div className="mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverUrl}
              alt={coverAlt || "Cover preview"}
              className="max-h-72 w-full object-cover"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2">
              <p className="font-mono text-[11px] text-slate-500">{coverUrl}</p>
              <div className="flex gap-2">
                <button
                  className="btn btn-secondary px-2.5 py-1.5 text-xs"
                  type="button"
                  disabled={uploadingCover}
                  onClick={() => coverInput.current?.click()}
                >
                  {uploadingCover ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <ImagePlus className="size-3.5" aria-hidden />
                  )}
                  Replace
                </button>
                <button
                  className="btn px-2.5 py-1.5 text-xs text-red-700 hover:bg-red-50"
                  type="button"
                  onClick={() => setCoverUrl("")}
                >
                  <Trash2 className="size-3.5" aria-hidden /> Remove
                </button>
              </div>
            </div>
          </div>
        ) : (
          <button
            className="mt-1.5 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-sm font-medium text-slate-600 hover:border-emerald-300 hover:bg-emerald-50/40"
            type="button"
            disabled={uploadingCover}
            onClick={() => coverInput.current?.click()}
          >
            {uploadingCover ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <ImagePlus className="size-4" aria-hidden />
            )}
            {uploadingCover ? "Uploading…" : "Upload a cover image"}
          </button>
        )}

        <div className="mt-3">
          <label className="label" htmlFor="coverImageAlt">
            Cover description (alt text)
          </label>
          <input
            className="input"
            id="coverImageAlt"
            name="coverImageAlt"
            value={coverAlt}
            onChange={(event) => setCoverAlt(event.target.value)}
            maxLength={180}
            placeholder="e.g. A bursar reviewing matched M-Pesa receipts"
          />
          {error("coverImageAlt") ? <p className="field-error">{error("coverImageAlt")}</p> : null}
        </div>
        <p className="hint">
          JPEG, PNG, WebP or GIF up to 3 MB. Images are stored by this platform and served from
          this site, so the page never loads a third-party image. Leave it empty for a text-only
          post.
        </p>
        {uploadError ? (
          <p role="alert" className="field-error">
            {uploadError}
          </p>
        ) : null}
      </div>

      <div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="label mb-0" htmlFor="body">
            Body
          </label>
          <div className="flex items-center gap-3">
            <input
              ref={bodyFileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              onChange={(event) => onBodyImagePicked(event.target.files?.[0])}
            />
            <button
              className="btn btn-secondary px-2.5 py-1.5 text-xs"
              type="button"
              disabled={uploadingBody}
              onClick={() => bodyFileInput.current?.click()}
            >
              {uploadingBody ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <ImagePlus className="size-3.5" aria-hidden />
              )}
              {uploadingBody ? "Uploading…" : "Insert image"}
            </button>
            <span className="text-xs text-slate-400">{body.length}/20000</span>
          </div>
        </div>
        <textarea
          ref={bodyInput}
          className="input mt-1.5 min-h-[28rem] leading-7"
          id="body"
          name="body"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          required
          maxLength={20_000}
          placeholder={
            "Write the post here.\n\n## A heading\n\nA paragraph. **Bold**, *italic* and `code` work.\n\n- A bullet\n- Another bullet\n\n> A pull quote."
          }
        />
        {error("body") ? <p className="field-error">{error("body")}</p> : null}
        <p className="hint">
          Plain text with light formatting: <code>##</code> headings, <code>-</code> lists,{" "}
          <code>&gt;</code> quotes, <code>**bold**</code>, <code>*italic*</code>,{" "}
          <code>`code`</code> and <code>![alt](url)</code> images. Use the button above to upload
          and place one at the cursor. Raw HTML is never rendered.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Saving…" : mode === "create" ? "Create post" : "Save changes"}
        </button>
        <p className="text-xs text-slate-500">
          Published posts appear on the public blog immediately.
        </p>
      </div>
    </form>
  );
}
