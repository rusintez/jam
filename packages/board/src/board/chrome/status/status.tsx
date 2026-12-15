import * as React from "react";
import { BoardAccount } from "./account";
import { BoardActions } from "./actions";
import { BoardPresence } from "./presence";
import { BoardTitle } from "./title";
import type { DocumentStatusProps } from "./types";

export function DocumentStatus(props: DocumentStatusProps) {
  return (
    <div className="board-top">
      <div className="board-pill board-title-pill board-title-pill--status">
        <a
          className="board-back-arrow"
          href="/"
          aria-label="Back to files"
          title="Back to files"
        >
          ←
        </a>
        <BoardTitle
          title={props.title}
          readOnly={props.readOnly}
          onTitleChange={props.onTitleChange}
        />
        <BoardActions {...props} />
        <BoardPresence users={props.users} user={props.user} />
        <span className="board-status-divider" aria-hidden="true" />
        <BoardAccount user={props.user} signInHref={props.signInHref} />
      </div>
    </div>
  );
}
