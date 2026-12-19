import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  IWorkspaceHome,
  IWorkspaceTeam,
} from "@uikit/shell-api/contracts";
import {
  isModelId,
  isThinkingLevel,
  MODEL_OPTIONS,
  THINKING_OPTIONS,
  thinkingLevelsFor,
} from "../../engine/models";
import { Avatar } from "../avatar";
import type {
  IWorkspaceApprovalForm,
  IWorkspaceModelForm,
  IWorkspaceRenameForm,
} from "./useWorkspaceSettings";

const expiryText = (timestamp: number) => {
  try {
    return new Date(timestamp).toLocaleDateString();
  } catch {
    return "";
  }
};

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="shell-settings-stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function WorkspaceOverview({
  home,
  team,
  seatLimit,
}: {
  home: IWorkspaceHome;
  team: IWorkspaceTeam | null;
  seatLimit: number;
}) {
  const memberCount = team?.members.length ?? 0;
  return (
    <section className="shell-settings-section">
      <div className="shell-settings-section-head">
        <h2>Overview</h2>
        <span>{home.workspace.slug}</span>
      </div>
      <div className="shell-settings-stats">
        <StatCard label="Projects" value={String(home.projects.length)} />
        <StatCard label="Threads" value={String(home.threads.length)} />
        <StatCard label="Sandboxes" value={String(home.sandboxes.length)} />
        <StatCard label="Team" value={`${memberCount} / ${seatLimit} seats`} />
        <StatCard
          label="Pending invites"
          value={String(team?.invites.length ?? 0)}
        />
      </div>
    </section>
  );
}

const APPROVAL_POLICY_ITEMS = [
  {
    value: "destructive",
    label: "Destructive & external actions",
  },
  {
    value: "all",
    label: "All mutations (incl. shell & writes)",
  },
];

function ApprovalPolicyField({ form }: { form: IWorkspaceApprovalForm }) {
  return (
    <div className="shell-settings-form">
      <Field>
        <FieldLabel>Require approval for</FieldLabel>
        <Select
          items={APPROVAL_POLICY_ITEMS}
          value={form.policy}
          onValueChange={value => {
            if (value === "destructive" || value === "all") {
              form.setPolicy(value);
            }
          }}
        >
          <SelectTrigger aria-label="Approval policy">
            <SelectValue placeholder="Destructive & external actions" />
          </SelectTrigger>
          <SelectContent>
            {APPROVAL_POLICY_ITEMS.map(item => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Button
        variant="default"
        disabled={form.busy || !form.dirty}
        onClick={form.submit}
      >
        {form.busy ? "Saving…" : "Save policy"}
      </Button>
    </div>
  );
}

export function WorkspaceApprovalSection({
  form,
}: {
  form: IWorkspaceApprovalForm;
}) {
  return (
    <section className="shell-settings-section">
      <div className="shell-settings-section-head">
        <h2>Approval policy</h2>
        <span>Applies to agent tool calls in this workspace</span>
      </div>
      <ApprovalPolicyField form={form} />
      <p className="shell-settings-note">
        Destructive & external gates deletes, member removals, invite revokes,
        and public site changes. All mutations also gates shell writes/commands
        and other state changes.
      </p>
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
      {form.saved ? (
        <p className="shell-form-success" role="status">
          Approval policy saved.
        </p>
      ) : null}
    </section>
  );
}

const DEFAULT_MODEL_ITEMS = MODEL_OPTIONS.map(option => ({
  value: option.id,
  label: option.label,
}));

function ModelDefaultField({ form }: { form: IWorkspaceModelForm }) {
  return (
    <Field>
      <FieldLabel>Model</FieldLabel>
      <Select
        items={DEFAULT_MODEL_ITEMS}
        value={form.modelId}
        onValueChange={value => {
          if (isModelId(value)) form.setModelId(value);
        }}
      >
        <SelectTrigger aria-label="Default model">
          <SelectValue placeholder="DeepSeek V4.1 Flash" />
        </SelectTrigger>
        <SelectContent>
          {DEFAULT_MODEL_ITEMS.map(item => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function ThinkingDefaultField({ form }: { form: IWorkspaceModelForm }) {
  const items = THINKING_OPTIONS.filter(option =>
    thinkingLevelsFor(form.modelId).includes(option.id),
  ).map(option => ({ value: option.id, label: option.label }));
  return (
    <Field>
      <FieldLabel>Thinking level</FieldLabel>
      <Select
        items={items}
        value={form.thinkingLevel}
        onValueChange={value => {
          if (isThinkingLevel(value)) form.setThinkingLevel(value);
        }}
      >
        <SelectTrigger aria-label="Default thinking level">
          <SelectValue placeholder="Low" />
        </SelectTrigger>
        <SelectContent>
          {items.map(item => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function WorkspaceModelSection({ form }: { form: IWorkspaceModelForm }) {
  return (
    <section className="shell-settings-section">
      <div className="shell-settings-section-head">
        <h2>Default model</h2>
        <span>New threads inherit this model and thinking level</span>
      </div>
      <div className="shell-settings-form shell-settings-model-form">
        <ModelDefaultField form={form} />
        <ThinkingDefaultField form={form} />
        <Button
          variant="default"
          disabled={form.busy || !form.dirty}
          onClick={form.submit}
        >
          {form.busy ? "Saving…" : "Save model"}
        </Button>
      </div>
      <p className="shell-settings-note">
        Per-thread selections override this default. DeepSeek V4 Pro supports
        high and max thinking levels.
      </p>
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
      {form.saved ? (
        <p className="shell-form-success" role="status">
          Default model saved.
        </p>
      ) : null}
    </section>
  );
}

export function WorkspaceRenameSection({
  form,
}: {
  form: IWorkspaceRenameForm;
}) {
  return (
    <section className="shell-settings-section">
      <div className="shell-settings-section-head">
        <h2>Workspace name</h2>
        <span>Shown in the switcher and top bar</span>
      </div>
      <div className="shell-settings-form">
        <Field data-invalid={Boolean(form.error) || undefined}>
          <FieldLabel>Name</FieldLabel>
          <Input
            name="workspace-rename"
            value={form.name}
            onChange={event => form.setName(event.currentTarget.value)}
            placeholder="Workspace name"
          />
        </Field>
        <Button
          variant="default"
          disabled={form.busy || !form.dirty}
          onClick={form.submit}
        >
          {form.busy ? "Saving…" : "Save name"}
        </Button>
      </div>
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
      {form.saved ? (
        <p className="shell-form-success" role="status">
          Workspace name saved.
        </p>
      ) : null}
    </section>
  );
}

function MemberRow({ member }: { member: IWorkspaceTeam["members"][number] }) {
  const name = member.name || member.email;
  return (
    <article className="shell-settings-member">
      <Avatar name={name} small />
      <div className="shell-settings-member-copy">
        <strong>{name}</strong>
        <span>{member.email}</span>
      </div>
      <span className="shell-pill">
        {member.role === "principal" ? "Principal" : "Member"}
      </span>
    </article>
  );
}

function InviteRow({ invite }: { invite: IWorkspaceTeam["invites"][number] }) {
  return (
    <article className="shell-settings-member">
      <div className="shell-settings-member-copy">
        <strong>{invite.email ?? "Anyone with link"}</strong>
        <span>
          {invite.threadTitle} · expires {expiryText(invite.expiresAt)}
        </span>
      </div>
      <span className="shell-pill">
        {invite.kind === "link" ? "Share link" : "Pending"}
      </span>
    </article>
  );
}

export function WorkspaceTeamSection({
  team,
  loading,
  error,
}: {
  team: IWorkspaceTeam | null;
  loading: boolean;
  error: string;
}) {
  return (
    <section className="shell-settings-section">
      <div className="shell-settings-section-head">
        <h2>Team overview</h2>
        <span>Account team shared across workspaces</span>
      </div>
      {loading ? <p className="shell-settings-note">Loading team…</p> : null}
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
      {team ? (
        <div className="shell-settings-team">
          <h3>Members ({team.members.length})</h3>
          <div className="shell-settings-members">
            {team.members.map(member => (
              <MemberRow key={member.userId} member={member} />
            ))}
          </div>
          <h3>Pending invites ({team.invites.length})</h3>
          {team.invites.length === 0 ? (
            <p className="shell-settings-note">No pending invites.</p>
          ) : (
            <div className="shell-settings-members">
              {team.invites.map(invite => (
                <InviteRow key={invite.id} invite={invite} />
              ))}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}

export function WorkspaceDangerSection({
  disabled,
  onDelete,
}: {
  disabled: boolean;
  onDelete: () => void;
}) {
  return (
    <section className="shell-settings-section shell-settings-danger">
      <div className="shell-settings-section-head">
        <h2>Danger zone</h2>
      </div>
      <p className="shell-settings-note">
        Deleting this workspace removes its projects, threads, Library
        resources, files, sites, and sandboxes. Team members stay in the
        account.
      </p>
      {disabled ? (
        <p className="shell-settings-note">
          You must keep at least one workspace.
        </p>
      ) : null}
      <div>
        <Button disabled={disabled} onClick={onDelete}>
          Delete workspace
        </Button>
      </div>
    </section>
  );
}
