import * as React from "react";
import type { IOnboarding, IProfile } from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";

const labels: Array<[keyof IProfile, string]> = [
  ["goal", "First task"],
  ["audience", "Audience"],
  ["responsibility", "Role and responsibilities"],
  ["preference", "Preferred help"],
];

const savedRows = (record: IOnboarding) => {
  const profile = { ...record.profile, ...record.draft.profile };
  return labels.flatMap(([field, label]) => {
    const value = profile[field]?.trim();
    return value ? [{ label, value }] : [];
  });
};

const loadLegacyRecord = (
  transport: IShellTransport,
  workspaceId: string,
  onLoaded: (record: IOnboarding) => void,
) => {
  if (!workspaceId || !transport.getOnboarding) return () => undefined;
  let alive = true;
  void transport
    .getOnboarding(workspaceId)
    .then(next => {
      if (alive) onLoaded(next);
    })
    .catch(() => undefined);
  return () => {
    alive = false;
  };
};

function AnswersBody({ record }: { record: IOnboarding }) {
  const rows = savedRows(record);
  const guide = record.draft.styleGuide;
  const hasGuide = Boolean(guide?.content.trim());
  if (rows.length === 0 && !hasGuide) return null;
  return (
    <section className="shell-settings-section">
      <div className="shell-settings-section-head">
        <h2>Earlier setup answers</h2>
        <span>Private to you</span>
      </div>
      <p className="shell-settings-note">
        Saved from the earlier setup conversation. Copy anything still useful
        into your threads or company guide.
      </p>
      {rows.length > 0 ? (
        <div className="shell-settings-stats">
          {rows.map(row => (
            <div key={row.label} className="shell-settings-stat">
              <span>{row.label}</span>
              <strong>{row.value}</strong>
            </div>
          ))}
        </div>
      ) : null}
      {hasGuide && guide ? (
        <p className="shell-settings-note">
          Earlier style guide draft: <strong>{guide.name}</strong>
        </p>
      ) : null}
    </section>
  );
}

export function LegacySetupAnswers({
  workspaceId,
  transport,
}: {
  workspaceId: string;
  transport: IShellTransport;
}) {
  const [record, setRecord] = React.useState<IOnboarding | null>(null);
  React.useEffect(
    () => loadLegacyRecord(transport, workspaceId, setRecord),
    [transport, workspaceId],
  );
  if (!record || record.status !== "in_progress") return null;
  return <AnswersBody record={record} />;
}
