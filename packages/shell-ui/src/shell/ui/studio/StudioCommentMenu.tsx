import * as React from "react";
import {
  CheckCheckIcon,
  ChevronDownIcon,
  MessageSquarePlusIcon,
  MessagesSquareIcon,
  PinIcon,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { IStudioCommentsState } from "./useStudioComments";

function CommentActions({ comments }: { comments: IStudioCommentsState }) {
  return (
    <>
      <DropdownMenuCheckboxItem
        checked={comments.commentMode}
        onCheckedChange={() => comments.toggleCommentMode()}
        closeOnClick
        aria-label="Add comment"
      >
        <MessageSquarePlusIcon size={14} aria-hidden="true" />
        Add comment
      </DropdownMenuCheckboxItem>
      <DropdownMenuCheckboxItem
        checked={comments.pinsVisible}
        onCheckedChange={() => comments.togglePins()}
        closeOnClick
        aria-label="Comment pins"
      >
        <PinIcon size={14} aria-hidden="true" />
        Comment pins
      </DropdownMenuCheckboxItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem aria-label="All comments" onClick={comments.openAll}>
        <MessagesSquareIcon size={14} aria-hidden="true" />
        All comments
        <DropdownMenuShortcut className="tracking-normal">
          {comments.commentsCount}
        </DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem
        aria-label="Resolve all comments"
        disabled={comments.resolvableOpenCount === 0}
        onClick={() => {
          comments.dismiss();
          comments.resolveAll();
        }}
      >
        <CheckCheckIcon size={14} aria-hidden="true" />
        Resolve all comments
      </DropdownMenuItem>
    </>
  );
}

export function StudioCommentMenu({
  comments,
}: {
  comments: IStudioCommentsState;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="shell-studio-tool shell-studio-menu-trigger"
            data-active={comments.commentMode ? true : undefined}
            aria-label="Comment actions"
            title="Comment actions"
          >
            <MessageSquarePlusIcon size={14} aria-hidden="true" />
            <ChevronDownIcon size={10} aria-hidden="true" />
          </button>
        }
      />
      <DropdownMenuContent
        className="shell-studio-comment-actions-menu"
        align="end"
        sideOffset={6}
      >
        <CommentActions comments={comments} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
