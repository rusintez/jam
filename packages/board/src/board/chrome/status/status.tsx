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
        {props.showBack === false ? null : (
          <a
            className="board-back-arrow"
            href="/"
            aria-label="Back to files"
            title="Back to files"
          >
            ←
          </a>
        )}
        {props.showTitle === false ? null : (
          <BoardTitle
            title={props.title}
            readOnly={props.readOnly || props.canRenameTitle === false}
            onTitleChange={props.onTitleChange}
          />
        )}
        <BoardActions {...props} />
        <BoardPresence users={props.users} user={props.user} />
        {props.showAccount === false ? null : (
          <>
            <span className="board-status-divider" aria-hidden="true" />
            <BoardAccount user={props.user} signInHref={props.signInHref} />
          </>
        )}
      </div>
    </div>
  );
}
