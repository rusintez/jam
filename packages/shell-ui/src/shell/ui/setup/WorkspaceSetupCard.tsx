import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type {
  ISetupAction,
  ISetupActionId,
  IWorkspaceSetup,
} from "@uikit/shell-api/contracts";
import { CheckIcon, ChevronDownIcon, MoreHorizontalIcon } from "lucide-react";
import {
  setupActionMeta,
  setupActions,
  setupCountLabel,
  setupEmailPlaceholders,
  setupFinished,
  setupFirstOpenId,
  setupProgress,
  setupSkippedActions,
  setupStatusLabel,
} from "../../engine/setup";
import { useWorkspaceSetup } from "./WorkspaceSetupProvider";

const RING_RADIUS = 9;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function ProgressRing({
  summary,
  finished,
}: {
  summary: IWorkspaceSetup;
  finished: boolean;
}) {
  const progress = setupProgress(summary);
  const offset = RING_CIRCUMFERENCE * (1 - progress);
  const setAside = finished && summary.skipped.length > 0;
  return (
    <svg
      className="shell-setup-ring"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle
        className="shell-setup-ring-track"
        cx="12"
        cy="12"
        r={RING_RADIUS}
        fill="none"
        strokeWidth="2.5"
      />
      <circle
        className="shell-setup-ring-value"
        data-set-aside={setAside ? "true" : undefined}
        cx="12"
        cy="12"
        r={RING_RADIUS}
        fill="none"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={RING_CIRCUMFERENCE}
        strokeDashoffset={offset}
        transform="rotate(-90 12 12)"
      />
    </svg>
  );
}

function SetupCircle({ action }: { action: ISetupAction }) {
  if (action.status === "completed") {
    return (
      <span className="shell-setup-circle" data-status="completed">
        <CheckIcon size={12} aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="shell-setup-circle" data-status={action.status}>
      {action.status === "skipped" ? (
        <span className="shell-setup-circle-dash" aria-hidden="true" />
      ) : null}
    </span>
  );
}

const rowHint = (action: ISetupAction, firstOpenId: ISetupActionId | null) => {
  if (action.status === "open" && action.id === firstOpenId) {
    return setupActionMeta(action.id).hint;
  }
  if (
    action.status === "completed" &&
    action.id === "invite" &&
    action.linkReady
  ) {
    return "Invite link ready";
  }
  return null;
};

function RowMenu({ action }: { action: ISetupAction }) {
  const { busy, skip } = useWorkspaceSetup();
  const meta = setupActionMeta(action.id);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="shell-setup-row-menu-trigger"
            aria-label={`Options for ${meta.title}`}
            disabled={busy}
          >
            <MoreHorizontalIcon size={14} aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent
        className="shell-profile-menu"
        align="end"
        sideOffset={4}
      >
        <DropdownMenuItem onClick={() => void skip(action.id)}>
          Skip for now
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SetupRow({
  action,
  firstOpenId,
}: {
  action: ISetupAction;
  firstOpenId: ISetupActionId | null;
}) {
  const { busy, perform } = useWorkspaceSetup();
  const meta = setupActionMeta(action.id);
  const hint = rowHint(action, firstOpenId);
  const statusText =
    action.status === "completed"
      ? "Completed"
      : action.status === "skipped"
        ? "Skipped"
        : "Not set up";
  return (
    <li
      className="shell-setup-row"
      data-status={action.status}
      data-action={action.id}
    >
      <button
        type="button"
        className="shell-setup-row-main"
        disabled={busy}
        aria-label={`${meta.title} — ${statusText}`}
        onClick={() => void perform(action.id)}
      >
        <SetupCircle action={action} />
        <span className="shell-setup-row-copy">
          <span className="shell-setup-row-title">{meta.title}</span>
          {hint ? <span className="shell-setup-row-hint">{hint}</span> : null}
        </span>
      </button>
      {action.status === "open" ? <RowMenu action={action} /> : null}
    </li>
  );
}

function SkippedSection() {
  const { summary, busy, restoreAction } = useWorkspaceSetup();
  if (!summary) return null;
  const skipped = setupSkippedActions(summary);
  if (skipped.length === 0) return null;
  return (
    <div className="shell-setup-skipped">
      <span className="shell-setup-skipped-head">Skipped</span>
      {skipped.map(action => (
        <div className="shell-setup-skipped-row" key={action.id}>
          <span>{setupActionMeta(action.id).title}</span>
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => void restoreAction(action.id)}
          >
            Restore
          </Button>
        </div>
      ))}
    </div>
  );
}

function EmailPlaceholders() {
  return (
    <div className="shell-setup-email">
      <span className="shell-setup-email-title">Connect email</span>
      <div className="shell-setup-email-list">
        {setupEmailPlaceholders.map(item => (
          <span
            key={item.name}
            className="shell-setup-placeholder"
            aria-label={`${item.name} — ${item.status}`}
          >
            {item.name}
            <span aria-hidden="true"> · {item.status}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function SetupBody({ firstOpenId }: { firstOpenId: ISetupActionId | null }) {
  const { summary, error } = useWorkspaceSetup();
  if (!summary) return null;
  return (
    <div className="shell-setup-body">
      {error ? (
        <p className="shell-setup-error" role="alert">
          {error}
        </p>
      ) : null}
      <ul className="shell-setup-list">
        {setupActions.map(meta => {
          const action = summary.actions.find(item => item.id === meta.id);
          if (!action || action.status === "skipped") return null;
          return (
            <SetupRow
              key={action.id}
              action={action}
              firstOpenId={firstOpenId}
            />
          );
        })}
      </ul>
      <SkippedSection />
      <EmailPlaceholders />
    </div>
  );
}

function SetupHeaderMenu({
  busy,
  onHide,
}: {
  busy: boolean;
  onHide: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="shell-setup-menu-trigger"
            aria-label="Workspace setup options"
            disabled={busy}
          >
            <MoreHorizontalIcon size={14} aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent
        className="shell-profile-menu"
        align="end"
        sideOffset={4}
      >
        <DropdownMenuItem onClick={onHide}>Hide</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CardHeader({
  summary,
  heading,
  finished,
  expanded,
  onToggle,
}: {
  summary: IWorkspaceSetup;
  heading: string;
  finished: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { busy, hide } = useWorkspaceSetup();
  return (
    <div className="shell-setup-head">
      <button
        type="button"
        className="shell-setup-toggle"
        aria-expanded={expanded}
        aria-label={`${heading}, ${setupCountLabel(summary)}`}
        onClick={onToggle}
      >
        <ProgressRing summary={summary} finished={finished} />
        <span className="shell-setup-heading">{heading}</span>
        <span className="shell-setup-count">{setupCountLabel(summary)}</span>
        <ChevronDownIcon
          className="shell-setup-chevron"
          data-open={expanded ? "true" : undefined}
          size={15}
          aria-hidden="true"
        />
      </button>
      <SetupHeaderMenu busy={busy} onHide={() => void hide()} />
    </div>
  );
}

type ISetupCardState = {
  finished: boolean;
  expanded: boolean;
  toggle: () => void;
};

const useSetupCardState = (
  summary: IWorkspaceSetup | null,
  toggleCollapsed: () => Promise<void>,
): ISetupCardState => {
  const [openedFinishedRevision, setOpenedFinishedRevision] = React.useState<
    number | null
  >(null);
  const finished = Boolean(summary && setupFinished(summary));
  const shouldAutoCollapse = Boolean(
    summary && finished && !summary.hidden && !summary.collapsed,
  );
  React.useEffect(() => {
    if (shouldAutoCollapse) void toggleCollapsed();
  }, [shouldAutoCollapse, toggleCollapsed]);
  const expanded = summary
    ? finished
      ? openedFinishedRevision === summary.revision
      : !summary.collapsed
    : false;
  const toggle = () => {
    if (!summary) return;
    if (!finished) {
      void toggleCollapsed();
      return;
    }
    setOpenedFinishedRevision(current =>
      current === summary.revision ? null : summary.revision,
    );
  };
  return { finished, expanded, toggle };
};

function SetupLoadingCard() {
  return (
    <section
      className="shell-setup-card shell-setup-loading"
      aria-label="Workspace setup"
      aria-busy="true"
    >
      <div className="shell-setup-head">
        <span className="shell-setup-heading">Set up your workspace</span>
      </div>
      <p className="shell-setup-loading-text">Loading setup…</p>
    </section>
  );
}

function SetupCardContent({
  summary,
  card,
}: {
  summary: IWorkspaceSetup;
  card: ISetupCardState;
}) {
  const firstOpenId = setupFirstOpenId(summary);
  const heading = setupStatusLabel(summary);
  return (
    <section className="shell-setup-card" aria-label="Workspace setup">
      <CardHeader
        summary={summary}
        heading={heading}
        finished={card.finished}
        expanded={card.expanded}
        onToggle={card.toggle}
      />
      <span className="shell-setup-live" role="status" aria-live="polite">
        {`Setup progress: ${setupCountLabel(summary)} complete`}
      </span>
      {card.expanded ? <SetupBody firstOpenId={firstOpenId} /> : null}
    </section>
  );
}

export function WorkspaceSetupCard() {
  const { summary, loading, toggleCollapsed } = useWorkspaceSetup();
  const card = useSetupCardState(summary, toggleCollapsed);
  if (loading && !summary) return <SetupLoadingCard />;
  if (!summary || summary.hidden) return null;
  return <SetupCardContent summary={summary} card={card} />;
}
