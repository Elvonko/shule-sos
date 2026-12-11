"use client";

export function DeletePostForm({
  action,
  postId,
  title,
}: {
  action: (formData: FormData) => Promise<void>;
  postId: string;
  title: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(`Delete “${title}”? This cannot be undone.`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="postId" value={postId} />
      <button
        className="btn w-full border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
        type="submit"
      >
        Delete post
      </button>
    </form>
  );
}
