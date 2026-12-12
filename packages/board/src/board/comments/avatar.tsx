import * as React from "react";
import type { CommentAuthor } from "./types";
import { initials } from "./format";

export function CommentAvatar({ author }: { author: CommentAuthor }) {
  return (
    <span className="board-comment-avatar" aria-hidden="true">
      {author.picture ? (
        <img src={author.picture} alt="" referrerPolicy="no-referrer" />
      ) : (
        initials(author)
      )}
    </span>
  );
}
