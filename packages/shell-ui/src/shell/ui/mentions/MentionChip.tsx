import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useInRouterContext, useLinkClickHandler } from "react-router-dom";
import type { IMentionKind, IMentionPart } from "@uikit/shell-api/contracts";
import {
  BoxIcon,
  FileTextIcon,
  GlobeIcon,
  LayoutDashboardIcon,
  MailIcon,
  PaletteIcon,
  PlugIcon,
  SparklesIcon,
  TerminalIcon,
} from "lucide-react";
import {
  mentionDestination,
  mentionKindLabel,
  type IMentionDestination,
  type IMentionTarget,
} from "../../engine/mentions";
import { ShellViewContext } from "../shell-view-context";
import { useMentionDirectory } from "./mention-directory";

const ICON_PROPS = {
  className: "shell-mention-icon",
  size: 12,
  "aria-hidden": true,
} as const;

const KIND_ICONS: Record<IMentionKind, React.ReactNode> = {
  user: null,
  site: <GlobeIcon {...ICON_PROPS} />,
  design: <PaletteIcon {...ICON_PROPS} />,
  jam_board: <LayoutDashboardIcon {...ICON_PROPS} />,
  file: <FileTextIcon {...ICON_PROPS} />,
  skill: <SparklesIcon {...ICON_PROPS} />,
  connector: <PlugIcon {...ICON_PROPS} />,
  mailbox: <MailIcon {...ICON_PROPS} />,
  sandbox: <TerminalIcon {...ICON_PROPS} />,
  computer: <BoxIcon {...ICON_PROPS} />,
  other: <BoxIcon {...ICON_PROPS} />,
};

export function MentionKindIcon({ kind }: { kind: IMentionKind }) {
  return <>{KIND_ICONS[kind] ?? KIND_ICONS.other}</>;
}

export const mentionInitials = (label: string) =>
  label
    .split(/\s+/)
    .filter(Boolean)
    .map(word => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

/** Chip content shared by composer chips and rendered message mentions. */
export function MentionChipBody({
  kind,
  label,
}: {
  kind: IMentionKind;
  label: string;
}) {
  if (kind === "user") {
    return (
      <>
        <span className="shell-mention-avatar" aria-hidden="true">
          <span className="shell-mention-initials">
            {mentionInitials(label)}
          </span>
        </span>
        <span className="shell-mention-label">{label}</span>
      </>
    );
  }
  return (
    <>
      <MentionKindIcon kind={kind} />
      <span className="shell-mention-label">{label}</span>
    </>
  );
}

/** Static markup for composer chips rendered outside React's tree. */
export const mentionChipMarkup = (kind: IMentionKind, label: string) =>
  renderToStaticMarkup(<MentionChipBody kind={kind} label={label} />);

function RoutedMentionLink({
  href,
  title,
  children,
}: {
  href: string;
  title: string;
  children: React.ReactNode;
}) {
  const onClick = useLinkClickHandler<HTMLAnchorElement>(href);
  return (
    <a href={href} className="shell-mention" title={title} onClick={onClick}>
      {children}
    </a>
  );
}

function ResourceMentionLink({
  kind,
  label,
  destination,
}: {
  kind: IMentionKind;
  label: string;
  destination: IMentionDestination;
}) {
  const routed = useInRouterContext();
  const title = `${mentionKindLabel(kind)} · ${label}`;
  const body = <MentionChipBody kind={kind} label={label} />;
  if (destination.external) {
    return (
      <a
        className="shell-mention"
        href={destination.href}
        title={title}
        target="_blank"
        rel="noreferrer"
      >
        {body}
      </a>
    );
  }
  if (routed) {
    return (
      <RoutedMentionLink href={destination.href} title={title}>
        {body}
      </RoutedMentionLink>
    );
  }
  return (
    <a className="shell-mention" href={destination.href} title={title}>
      {body}
    </a>
  );
}

function PersonMention({ label }: { label: string }) {
  return (
    <span
      className="shell-mention shell-mention-person"
      title={`Teammate · ${label}`}
    >
      <MentionChipBody kind="user" label={label} />
    </span>
  );
}

function UnavailableMention({
  kind,
  label,
}: {
  kind: IMentionKind;
  label: string;
}) {
  return (
    <span
      className="shell-mention shell-mention-unavailable"
      title="This resource is no longer in Library"
    >
      <MentionChipBody kind={kind} label={label} />
      <span className="shell-mention-tag">Unavailable</span>
    </span>
  );
}

const destinationFor = (
  view: React.ContextType<typeof ShellViewContext>,
  target: IMentionTarget | null,
): IMentionDestination | null => {
  const accountId = view?.state.activeAccountId ?? null;
  if (!target || !accountId) return null;
  return mentionDestination(accountId, target);
};

export function MessageMention({ part }: { part: IMentionPart }) {
  const view = React.useContext(ShellViewContext);
  const { resolve } = useMentionDirectory();
  const target = resolve(part.kind, part.id);
  const label = target?.label ?? part.label;
  if (part.kind === "user") return <PersonMention label={label} />;
  const destination = destinationFor(view, target);
  return destination ? (
    <ResourceMentionLink
      kind={part.kind}
      label={label}
      destination={destination}
    />
  ) : (
    <UnavailableMention kind={part.kind} label={label} />
  );
}
