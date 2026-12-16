import * as React from "react";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import type { IMcpToken, IMcpTokenCreated } from "@uikit/shell-api/contracts";
import { CheckIcon, CopyIcon, KeyRoundIcon, Trash2Icon } from "lucide-react";
import type { IShellTransport } from "../transport/types";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

const copyText = async (value: string) => {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
};

function CopyField({
  label,
  value,
  name,
}: {
  label: string;
  value: string;
  name: string;
}) {
  const [copied, setCopied] = React.useState(false);
  const copy = async () => {
    setCopied(await copyText(value));
  };
  return (
    <Field name={name}>
      <FieldLabel>{label}</FieldLabel>
      <div className="shell-mcp-copy">
        <Input
          value={value}
          readOnly
          onFocus={event => event.currentTarget.select()}
        />
        <Button onClick={() => void copy()}>
          {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </Field>
  );
}

function CreatedToken({ created }: { created: IMcpTokenCreated }) {
  return (
    <div className="shell-mcp-created">
      <p className="shell-library-empty">
        Connected via Streamable HTTP MCP. This token is shown once; keep it
        secret.
      </p>
      <CopyField label="MCP server URL" value={created.url} name="mcp-url" />
      <CopyField label="Bearer token" value={created.token} name="mcp-token" />
    </div>
  );
}

function TokenRow({
  token,
  onRevoke,
}: {
  token: IMcpToken;
  onRevoke: (id: string) => void;
}) {
  return (
    <div className="shell-mcp-row">
      <span className="shell-library-glyph" aria-hidden="true">
        <KeyRoundIcon size={15} />
      </span>
      <div className="shell-mcp-row-copy">
        <strong>{token.name}</strong>
        <span>
          Created {new Date(token.createdAt).toLocaleDateString()}
          {token.lastUsedAt
            ? ` · Last used ${new Date(token.lastUsedAt).toLocaleDateString()}`
            : " · Never used"}
        </span>
      </div>
      <Button
        aria-label={`Revoke ${token.name}`}
        onClick={() => onRevoke(token.id)}
      >
        <Trash2Icon size={14} />
      </Button>
    </div>
  );
}

const useMcpTokenList = (transport?: IShellTransport) => {
  const [tokens, setTokens] = React.useState<IMcpToken[]>([]);
  const [error, setError] = React.useState("");
  const refresh = React.useCallback(async () => {
    if (!transport?.listMcpTokens) return;
    try {
      setTokens(await transport.listMcpTokens());
    } catch (nextError) {
      setError(errorText(nextError));
    }
  }, [transport]);
  React.useEffect(() => {
    let alive = true;
    if (!transport?.listMcpTokens) return;
    void transport
      .listMcpTokens()
      .then(next => {
        if (alive) setTokens(next);
      })
      .catch(nextError => {
        if (alive) setError(errorText(nextError));
      });
    return () => {
      alive = false;
    };
  }, [transport]);
  return { tokens, error, setError, refresh };
};

const useMcpTokenActions = (
  transport: IShellTransport | undefined,
  list: ReturnType<typeof useMcpTokenList>,
) => {
  const [created, setCreated] = React.useState<IMcpTokenCreated | null>(null);
  const [busy, setBusy] = React.useState(false);
  const create = async () => {
    if (!transport?.createMcpToken || busy) return;
    setBusy(true);
    list.setError("");
    try {
      setCreated(await transport.createMcpToken({ name: "MCP client" }));
      await list.refresh();
    } catch (nextError) {
      list.setError(errorText(nextError));
    } finally {
      setBusy(false);
    }
  };
  const revoke = async (tokenId: string) => {
    if (!transport?.revokeMcpToken) return;
    list.setError("");
    try {
      await transport.revokeMcpToken(tokenId);
      setCreated(current => (current?.id === tokenId ? null : current));
      await list.refresh();
    } catch (nextError) {
      list.setError(errorText(nextError));
    }
  };
  return { created, busy, create, revoke };
};

const useMcpTokens = (transport?: IShellTransport) => {
  const list = useMcpTokenList(transport);
  const actions = useMcpTokenActions(transport, list);
  return { ...list, ...actions };
};

export function McpAccessSection({
  transport,
}: {
  transport?: IShellTransport;
}) {
  const model = useMcpTokens(transport);
  if (!transport?.createMcpToken) return null;
  return (
    <section className="shell-library-section">
      <div className="shell-library-section-head">
        <h2>Agent access (MCP)</h2>
        <span>{model.tokens.length}</span>
      </div>
      <p className="shell-library-empty">
        Connect an MCP client so agents like CoS can read and manage this
        workspace within your permissions: projects, threads, teammates,
        invites, Library resources, and workspaces.
      </p>
      <div className="shell-library-actions">
        <Button
          data-variant="solid"
          disabled={model.busy}
          onClick={() => void model.create()}
        >
          {model.busy ? "Creating…" : "Create access token"}
        </Button>
      </div>
      {model.error ? (
        <p className="shell-form-error" role="alert">
          {model.error}
        </p>
      ) : null}
      {model.created ? <CreatedToken created={model.created} /> : null}
      {model.tokens.length > 0 ? (
        <div className="shell-mcp-list">
          {model.tokens.map(token => (
            <TokenRow
              key={token.id}
              token={token}
              onRevoke={id => void model.revoke(id)}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}
