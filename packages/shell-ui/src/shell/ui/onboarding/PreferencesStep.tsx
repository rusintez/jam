import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  IApprovalPolicy,
  IOnboardingStep,
  IWorkspaceSummary,
} from "@uikit/shell-api/contracts";
import { parseThemePreference } from "../../engine/theme";
import { useShellTheme } from "../theme";
import { usePushNotifications } from "../usePushNotifications";
import type { IShellTransport } from "../../transport/types";
import { useOnboarding } from "./OnboardingProvider";

const THEME_ITEMS = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const APPROVAL_ITEMS = [
  {
    value: "destructive",
    label: "Destructive & external actions",
  },
  { value: "all", label: "All mutations (incl. shell & writes)" },
];

type IPushState = ReturnType<typeof usePushNotifications>;

function AppearanceControl() {
  const { preference, setPreference } = useShellTheme();
  return (
    <div className="shell-onboarding-preference-row">
      <div>
        <strong>Appearance</strong>
        <span>This browser only. Preview changes immediately.</span>
      </div>
      <Select
        items={THEME_ITEMS}
        value={preference}
        onValueChange={value => setPreference(parseThemePreference(value))}
      >
        <SelectTrigger aria-label="Appearance">
          <SelectValue placeholder="System" />
        </SelectTrigger>
        <SelectContent>
          {THEME_ITEMS.map(item => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

const pushHint = (push: IPushState) => {
  if (!push.supported) {
    return push.needsIosInstall
      ? "Add Breezy to your Home Screen to enable notifications on this device."
      : "Notifications are not supported in this browser.";
  }
  if (push.permission === "denied") {
    return "Notifications are blocked. Allow them in your browser site settings, then reload.";
  }
  if (!push.configured)
    return "Push notifications are not configured on this server.";
  return "";
};

function PushActions({ push }: { push: IPushState }) {
  const hint = pushHint(push);
  if (hint) return <span className="shell-field-hint">{hint}</span>;
  if (!push.subscribed) {
    return (
      <div className="shell-onboarding-actions">
        <span className="shell-field-hint">Not enabled on this device.</span>
        <Button disabled={push.busy} onClick={push.enable}>
          Enable notifications
        </Button>
      </div>
    );
  }
  return (
    <div className="shell-onboarding-actions">
      <span className="shell-form-success">Enabled on this device</span>
      <Button disabled={push.busy} onClick={push.test}>
        Send test notification
      </Button>
      <Button disabled={push.busy} onClick={push.disable}>
        Turn off notifications
      </Button>
    </div>
  );
}

function NotificationsControl({
  push,
  error,
}: {
  push: IPushState;
  error: string;
}) {
  return (
    <div className="shell-onboarding-preference-row">
      <div>
        <strong>Push notifications</strong>
        <span>
          Alerts when someone replies, mentions you, or an approval needs you.
          Permission is requested only when you enable.
        </span>
      </div>
      <div className="shell-onboarding-push">
        <PushActions push={push} />
        {error ? (
          <p role="alert" className="shell-form-error">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

const useApprovalPolicy = (
  workspace: { id: string; approvalPolicy?: IApprovalPolicy },
  transport: IShellTransport,
  onUpdated: (workspace: IWorkspaceSummary) => void,
) => {
  const current = workspace.approvalPolicy ?? "destructive";
  const [policy, setPolicy] = React.useState<IApprovalPolicy>(current);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [saved, setSaved] = React.useState(false);
  const submit = () => {
    if (busy || policy === current || !transport.setWorkspaceApprovalPolicy)
      return;
    setBusy(true);
    setError("");
    setSaved(false);
    void transport
      .setWorkspaceApprovalPolicy(workspace.id, policy)
      .then(updated => {
        onUpdated(updated);
        setSaved(true);
        setBusy(false);
      })
      .catch(cause => {
        setError(
          cause instanceof Error ? cause.message : "Could not save policy",
        );
        setBusy(false);
      });
  };
  return { current, policy, setPolicy, busy, error, saved, submit };
};

function ApprovalSelect({
  policy,
  onChange,
}: {
  policy: IApprovalPolicy;
  onChange: (policy: IApprovalPolicy) => void;
}) {
  return (
    <Field>
      <FieldLabel>Require approval for</FieldLabel>
      <Select
        items={APPROVAL_ITEMS}
        value={policy}
        onValueChange={value => {
          if (value === "destructive" || value === "all") onChange(value);
        }}
      >
        <SelectTrigger aria-label="Workspace approval policy">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {APPROVAL_ITEMS.map(item => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function ApprovalControl({
  workspace,
  onUpdated,
}: {
  workspace: { id: string; approvalPolicy?: IApprovalPolicy };
  onUpdated: (workspace: IWorkspaceSummary) => void;
}) {
  const { transport } = useOnboarding();
  const form = useApprovalPolicy(workspace, transport, onUpdated);
  return (
    <div className="shell-onboarding-preference-row">
      <div>
        <strong>Tool approvals</strong>
        <span>
          Whole workspace. Default asks before destructive or external actions;
          all also asks before writes and shell commands.
        </span>
      </div>
      <div className="shell-onboarding-confirm">
        <ApprovalSelect policy={form.policy} onChange={form.setPolicy} />
        <div className="shell-onboarding-actions">
          <Button
            variant="default"
            disabled={form.busy || form.policy === form.current}
            onClick={form.submit}
          >
            {form.busy ? "Saving…" : "Save policy"}
          </Button>
          {form.saved ? (
            <span role="status" className="shell-form-success">
              Approval policy saved.
            </span>
          ) : null}
        </div>
        {form.error ? (
          <p role="alert" className="shell-form-error">
            {form.error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function PreferencesStep({
  principal,
  workspace,
  next,
  onContinue,
}: {
  principal: boolean;
  workspace: { id: string; approvalPolicy?: IApprovalPolicy };
  next: IOnboardingStep;
  onContinue: () => void;
}) {
  const { transport, api, save, busy } = useOnboarding();
  const [pushError, setPushError] = React.useState("");
  const push = usePushNotifications(transport, setPushError);
  const advance = async () => {
    const ok = await save({ step: next, status: "in_progress" });
    if (ok) onContinue();
  };
  return (
    <div className="shell-onboarding-step">
      <h3>Choose your defaults</h3>
      <p className="shell-onboarding-lead">
        Every control saves through its regular setting. Skipping keeps the
        current value.
      </p>
      <AppearanceControl />
      <NotificationsControl push={push} error={pushError} />
      {principal ? (
        <ApprovalControl
          workspace={workspace}
          onUpdated={updated => api.updateAccount(updated)}
        />
      ) : null}
      <div className="shell-onboarding-actions">
        <Button
          variant="default"
          disabled={busy}
          onClick={() => void advance()}
        >
          Continue
        </Button>
      </div>
    </div>
  );
}
