import "./docs.css";
import * as React from "react";
import { DocsLibrary } from "./docs/library";
import { useBoardTheme } from "./docs/theme";
import { DocsToolbar } from "./docs/toolbar";
import type { DocSummary, Session } from "./docs/types";

const loadDocs = async () => {
  const response = await fetch("/api/docs");
  if (!response.ok) throw new Error("Could not load boards");
  return (await response.json()) as { docs: DocSummary[] };
};

const loadRecent = async () => {
  const response = await fetch("/api/recent");
  if (!response.ok) return { docs: [] as DocSummary[] };
  return (await response.json()) as { docs: DocSummary[] };
};

const loadSession = async (): Promise<Session> => {
  const response = await fetch("/api/auth/session");
  if (!response.ok) return { user: null };
  return (await response.json()) as Session;
};

function useDocsData() {
  const [docs, setDocs] = React.useState<DocSummary[]>([]);
  const [recent, setRecent] = React.useState<DocSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const refresh = React.useCallback(async () => {
    try {
      const [next, visits] = await Promise.all([
        loadDocs(),
        loadRecent().catch(() => ({ docs: [] as DocSummary[] })),
      ]);
      setDocs(next.docs);
      setRecent(visits.docs);
      setError("");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not load boards",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  React.useEffect(() => {
    let active = true;
    void Promise.all([
      loadDocs(),
      loadRecent().catch(() => ({ docs: [] as DocSummary[] })),
    ])
      .then(([next, visits]) => {
        if (!active) return;
        setDocs(next.docs);
        setRecent(visits.docs);
      })
      .catch(reason => {
        if (active) {
          setError(
            reason instanceof Error ? reason.message : "Could not load boards",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return { docs, recent, loading, error, setError, refresh };
}

function useSession() {
  const [session, setSession] = React.useState<Session>({ user: null });
  React.useEffect(() => {
    let active = true;
    void loadSession()
      .then(next => {
        if (active) setSession(next);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  return session;
}

function useAuthGate() {
  const [checked, setChecked] = React.useState(false);
  React.useEffect(() => {
    void loadSession()
      .then(next => {
        if (next.user) setChecked(true);
        else window.location.replace("/login");
      })
      .catch(() => window.location.replace("/login"));
  }, []);
  return checked;
}

const createDoc = async (setError: (value: string) => void) => {
  setError("");
  try {
    const response = await fetch("/api/docs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    if (!response.ok) throw new Error("Could not create a board");
    const data = (await response.json()) as { doc: DocSummary };
    window.location.assign(`/board/${data.doc.id}`);
  } catch (reason) {
    setError(
      reason instanceof Error ? reason.message : "Could not create a board",
    );
  }
};

const duplicateDoc = async (
  doc: DocSummary,
  setError: (value: string) => void,
) => {
  setError("");
  const response = await fetch(`/api/docs/${doc.id}/duplicate`, {
    method: "POST",
  });
  if (!response.ok) {
    setError("Could not duplicate that board");
    return null;
  }
  const data = (await response.json()) as { doc: DocSummary };
  return data.doc.id;
};

function useDocActions({
  setError,
  refresh,
  setEditingId,
  draft,
}: {
  setError: (value: string) => void;
  refresh: () => Promise<void>;
  setEditingId: (value: string | null) => void;
  draft: string;
}) {
  const create = () => createDoc(setError);

  const saveRename = async (doc: DocSummary) => {
    if (!draft.trim()) return;
    const response = await fetch(`/api/docs/${doc.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: draft.trim() }),
    });
    if (!response.ok) {
      setError("Could not rename that board");
      return;
    }
    setEditingId(null);
    await refresh();
  };

  const duplicate = async (doc: DocSummary) => {
    const id = await duplicateDoc(doc, setError);
    if (id) window.location.assign(`/board/${id}`);
  };

  const remove = async (doc: DocSummary) => {
    if (!window.confirm(`Delete “${doc.title}”?`)) return;
    const response = await fetch(`/api/docs/${doc.id}`, { method: "DELETE" });
    if (!response.ok) {
      setError("Could not delete that board");
      return;
    }
    await refresh();
  };

  return { create, saveRename, duplicate, remove };
}

export function DocsPage() {
  const { docs, recent, loading, error, setError, refresh } = useDocsData();
  const session = useSession();
  const { theme, toggle } = useBoardTheme();
  const gateChecked = useAuthGate();
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");

  const { create, saveRename, duplicate, remove } = useDocActions({
    setError,
    refresh,
    setEditingId,
    draft,
  });

  if (!gateChecked || !session.user) {
    return <p className="docs-empty">Signing in…</p>;
  }

  return (
    <main className="docs-page" data-theme={theme}>
      <DocsToolbar
        user={session.user}
        theme={theme}
        onToggleTheme={toggle}
        onCreate={() => void create()}
      />
      <DocsLibrary
        docs={docs}
        recent={recent}
        loading={loading}
        error={error}
        editingId={editingId}
        draft={draft}
        setDraft={setDraft}
        setEditingId={setEditingId}
        onSaveRename={doc => void saveRename(doc)}
        onDuplicate={doc => void duplicate(doc)}
        onDelete={doc => void remove(doc)}
      />
    </main>
  );
}
