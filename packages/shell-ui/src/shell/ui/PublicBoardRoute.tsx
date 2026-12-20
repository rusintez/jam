import * as React from "react";
import { useParams } from "react-router-dom";
import {
  BoardApp,
  type BoardStateDoc,
  type IBoardCloud,
  type IBoardRuntime,
} from "@uikit/board";

type IPublicBoardPayload = {
  title: string;
  snapshot: BoardStateDoc;
};

const publicRuntime: IBoardRuntime = {
  features: {
    embedded: true,
    agent: false,
    comments: false,
    commentAgent: false,
    share: false,
    versions: false,
    images: false,
    account: false,
    renameTitle: false,
  },
};

function PublicBoardView({
  token,
  data,
}: {
  token: string;
  data: IPublicBoardPayload;
}) {
  const cloud = React.useMemo<IBoardCloud>(
    () => ({
      load: async () => ({ ...data.snapshot }),
      save: async () => {
        throw new Error("This board is read-only");
      },
    }),
    [data.snapshot],
  );
  return (
    <div className="shell-public-board">
      <BoardApp
        docId={token}
        cloud={cloud}
        role="viewer"
        user={null}
        runtime={publicRuntime}
      />
    </div>
  );
}

export function PublicBoardRoute() {
  const { token = "" } = useParams();
  const [data, setData] = React.useState<IPublicBoardPayload | null>(null);
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    let active = true;
    fetch(`/api/public/boards/${encodeURIComponent(token)}`)
      .then(async response => {
        if (!response.ok) throw new Error("Board not found");
        return (await response.json()) as IPublicBoardPayload;
      })
      .then(payload => {
        if (active) setData(payload);
      })
      .catch(cause => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Board not found");
        }
      });
    return () => {
      active = false;
    };
  }, [token]);
  if (error) {
    return <p className="shell-public-board-error">{error}</p>;
  }
  if (!data) {
    return <p className="shell-public-board-error">Loading board…</p>;
  }
  return <PublicBoardView token={token} data={data} />;
}
