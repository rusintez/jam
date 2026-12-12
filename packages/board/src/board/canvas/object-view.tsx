import * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import { BoardObject as BoardObjectPart } from "../parts";
import type { BoardObject as BoardObjectModel } from "../model";
import { DiamondBackground, ObjectContent } from "./object-content";
import { ObjectEditor } from "./object-editor";

type BoardApi = TypesOf<typeof board>["api"];

export function ObjectView({
  id,
  object,
  editing,
  api,
}: {
  id: string;
  object: BoardObjectModel;
  editing: boolean;
  api: BoardApi;
}) {
  return (
    <BoardObjectPart value={id} className="board-object">
      {object.kind === "diamond" ? <DiamondBackground object={object} /> : null}
      {editing ? (
        <ObjectEditor id={id} object={object} api={api} />
      ) : (
        <ObjectContent object={object} api={api} />
      )}
    </BoardObjectPart>
  );
}
