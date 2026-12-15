import React, { useState } from "react";
import { MessageCircle, Send, Trash2 } from "lucide-react";
import { useAddComment, useDeleteComment } from "../../hooks/useCollab";
import { timeAgo } from "../../utils/notifications";

const MAX_COMMENT = 1000;

// The comment button for a stop or food spot, and its thread when opened. `comments` is
// collab.comments[target][voteKey]. `children` (e.g. the thumbs up) sits on the same row.
export default function StopComments({ tripId, target, commentKey, comments = [], title, children }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const add = useAddComment(tripId);
  const remove = useDeleteComment(tripId);
  const threadId = `comments-${target}-${commentKey}`.replace(/[^\w-]/g, "_");

  const submit = (e) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body || add.isPending) return;
    add.mutate({ target, key: commentKey, body }, { onSuccess: () => setDraft("") });
  };

  return (
    <div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {children}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={threadId}
          aria-label={`${open ? "Hide" : "Show"} comments on ${title}${comments.length ? ` (${comments.length})` : ""}`}
          className={`inline-flex min-h-[32px] flex-none items-center gap-1 rounded-full px-2.5 text-[13px] font-bold ring-1 transition ${
            open ? "bg-orchid-50 text-orchid-800 ring-orchid-300" : "text-orchid-800 ring-orchid-200 hover:bg-orchid-50"
          }`}
        >
          <MessageCircle size={14} aria-hidden="true" />
          {comments.length > 0 ? <span>{comments.length}</span> : <span>Comment</span>}
        </button>
      </div>

      {open && (
        <div id={threadId} className="mt-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
          {comments.length > 0 ? (
            <ul className="mb-3 space-y-2.5" aria-label={`Comments on ${title}`}>
              {comments.map((c) => (
                <li key={c.id} className="text-sm">
                  <div className="flex items-baseline gap-2">
                    <span className="font-bold text-slate-900">{c.isYou ? "You" : c.name}</span>
                    {c.createdAt && <span className="text-xs text-slate-500">{timeAgo(c.createdAt)}</span>}
                    {c.canDelete && (
                      <button
                        type="button"
                        onClick={() => remove.mutate({ target, key: commentKey, id: c.id })}
                        aria-label={`Delete ${c.isYou ? "your" : `${c.name}'s`} comment`}
                        className="ml-auto inline-flex h-7 w-7 flex-none items-center justify-center rounded-full text-slate-500 hover:bg-slate-200 hover:text-red-700"
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap break-words text-slate-700">{c.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-2 text-sm text-slate-600">No comments yet.</p>
          )}
          <form onSubmit={submit} className="flex items-end gap-2">
            <label className="sr-only" htmlFor={`${threadId}-input`}>
              Comment on {title}
            </label>
            <textarea
              id={`${threadId}-input`}
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, MAX_COMMENT))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) submit(e);
              }}
              rows={1}
              placeholder="Add a comment…"
              className="min-h-[40px] flex-1 resize-none rounded-xl border border-slate-300 bg-white px-3 py-2 text-[16px] sm:text-sm focus:border-orchid-500 focus:outline-none focus:ring-2 focus:ring-orchid-200"
            />
            <button
              type="submit"
              disabled={!draft.trim() || add.isPending}
              aria-label="Post comment"
              className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-orchid-700 text-white hover:bg-orchid-800 disabled:opacity-40"
            >
              <Send size={16} aria-hidden="true" />
            </button>
          </form>
          {add.isError && <p className="mt-2 text-sm text-red-600">{add.error.message}</p>}
          {remove.isError && <p className="mt-2 text-sm text-red-600">{remove.error.message}</p>}
        </div>
      )}
    </div>
  );
}
