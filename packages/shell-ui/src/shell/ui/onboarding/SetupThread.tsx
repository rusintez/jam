import * as React from "react";
import { useLocation } from "react-router-dom";
import { LockKeyholeIcon, SparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import type { IOnboarding, IOnboardingStep } from "@uikit/shell-api/contracts";
import { resumeStep, stepAllowed } from "../../engine/onboarding";
import {
  topicOrder,
  topics,
  type ITopic,
} from "../../engine/setup-conversation";
import { useOnboarding } from "./OnboardingProvider";
import { InterviewStep, ProfileMessages } from "./InterviewStep";
import { StyleGuideStep } from "./StyleGuideStep";
import { PreferencesStep } from "./PreferencesStep";
import { InviteStep } from "./InviteStep";
import { FinishStep } from "./FinishStep";

type IThreadProps = { record: IOnboarding; principal: boolean };
type IViewProps = IThreadProps & {
  step: IOnboardingStep;
  move: (step: IOnboardingStep) => void;
  chosen: string | null;
  choose: (id: string | null) => void;
};

function ThreadHeader() {
  const { busy, closeDialog, dismiss, record, state } = useOnboarding();
  return (
    <header className="shell-topbar setup-header">
      <SidebarTrigger
        className="shell-menu-toggle"
        aria-label="Toggle sidebar"
      />
      <LockKeyholeIcon size={14} />
      <strong>Private setup · {state.home?.workspace.name}</strong>
      {record?.status === "in_progress" && (
        <Button
          disabled={busy}
          variant="ghost"
          title="Clear setup drafts and keep saved settings"
          onClick={() => void dismiss()}
        >
          Dismiss
        </Button>
      )}
      <Button disabled={busy} onClick={() => void closeDialog()}>
        {record?.status === "in_progress" ? "Finish later" : "Close"}
      </Button>
    </header>
  );
}

const useVisit = ({ record, move }: IViewProps) => {
  const { save } = useOnboarding();
  return async (topic: ITopic) => {
    const previous = record.draft.topics ?? [];
    const draft = { ...record.draft, topics: [...previous, topic].slice(-12) };
    if (await save({ draft, step: topic, status: "in_progress" })) move(topic);
  };
};
function TopicChoices(props: IViewProps) {
  const { principal, record } = props;
  const visit = useVisit(props);
  const { busy } = useOnboarding();
  return (
    <div className="setup-options">
      {topicOrder(principal, record).map(topic => (
        <Button key={topic} disabled={busy} onClick={() => void visit(topic)}>
          {topics[topic]}
        </Button>
      ))}
    </div>
  );
}

function SetupMenu(props: IViewProps) {
  const { principal, record, move, chosen } = props;
  const { busy, state } = useOnboarding();
  return (
    <>
      <p>What would you like to do next? You can also finish here.</p>
      <div className="setup-options">
        <TopicChoices {...props} />
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => move("interview")}
        >
          About me
        </Button>
      </div>
      <FinishStep
        record={record}
        principal={principal}
        workspaceName={state.home!.workspace.name}
        chosenThreadId={chosen}
      />
    </>
  );
}

function ActiveTurn(props: IViewProps) {
  const { state } = useOnboarding();
  const visit = useVisit(props);
  const { record, principal, step, move, choose } = props;
  const { workspace, projects } = state.home!;
  const done = { next: "finish" as const, onContinue: () => move("finish") };
  switch (step) {
    case "welcome":
    case "interview":
      return (
        <InterviewStep
          record={record}
          principal={principal}
          onContinue={done.onContinue}
          visit={visit}
          shortcuts={<TopicChoices {...props} />}
        />
      );
    case "style":
      return (
        <StyleGuideStep
          {...done}
          record={record}
          workspaceId={workspace.id}
          workspaceName={workspace.name}
        />
      );
    case "preferences":
      return (
        <PreferencesStep
          {...done}
          principal={principal}
          workspace={workspace}
        />
      );
    case "invite":
      return (
        <InviteStep
          {...done}
          workspaceId={workspace.id}
          projects={projects}
          activeThreadId={state.activeThreadId}
          onChooseThread={choose}
        />
      );
    case "finish":
      return <SetupMenu {...props} />;
  }
}

const past: Record<ITopic, string> = {
  invite: "You can manage access from the thread’s invite menu.",
  style: "You can update the company guide in account settings.",
  preferences: "Your defaults are available from the profile menu.",
};
function PastTurns({ principal, record, step }: IViewProps) {
  const history = record.draft.topics ?? [];
  const position = Math.min(history.length, record.draft.profileAfter ?? 0);
  const profile = <ProfileMessages principal={principal} record={record} />;
  return (
    <>
      <div className="setup-byline">
        <SparklesIcon size={16} />
        Breezy
      </div>
      <p className="setup-intro">
        Your replies stay out of shared threads. Breezy uses AI to help you
        write and asks before saving your profile.
      </p>
      {position === 0 && profile}
      {history.map((topic, i) => (
        <React.Fragment key={i}>
          <p className="setup-user">{topics[topic]}</p>
          {i < history.length - 1 || step !== topic ? (
            <p>{past[topic]}</p>
          ) : null}
          {i + 1 === position && profile}
        </React.Fragment>
      ))}
    </>
  );
}

function ThreadBody(props: IViewProps) {
  const { error, busy, reload } = useOnboarding();
  const scroll = React.useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const scroller = node.closest(".setup-thread");
    if (!scroller) return;
    scroller.scrollTop = Math.max(
      0,
      node.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop -
        112,
    );
  }, []);
  return (
    <div
      className="setup-thread"
      role="region"
      aria-label="Private setup conversation"
    >
      <div className="setup-feed">
        <PastTurns {...props} />
        <div ref={scroll} key={props.step} className="setup-current">
          <ActiveTurn {...props} />
          {busy && <span role="status">Saving…</span>}
          {error && (
            <div className="shell-onboarding-error">
              <p role="alert">{error}</p>
              <Button disabled={busy} onClick={() => void reload()}>
                Reload
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Conversation({ record, principal }: IThreadProps) {
  const { initialStep, closeDialog, state, api } = useOnboarding();
  const [chosen, choose] = React.useState<string | null>(null);
  const [step, move] = React.useState(() =>
    initialStep && stepAllowed(principal, initialStep)
      ? initialStep
      : resumeStep(record, principal),
  );
  const { pathname } = useLocation();
  const original = React.useRef(pathname);
  React.useEffect(() => {
    if (original.current !== pathname) void closeDialog();
  }, [pathname, closeDialog]);
  const mobileOpen = React.useRef(state.sidebarOpen);
  React.useEffect(() => {
    if (mobileOpen.current) {
      mobileOpen.current = false;
      api.toggleSidebar();
    }
  }, [api]);
  return (
    <div className="shell-main-column">
      <ThreadHeader />
      <ThreadBody {...{ step, move, principal, record, chosen, choose }} />
    </div>
  );
}

export function SetupThread() {
  const { state, record, initialStep, conflictToken } = useOnboarding();
  if (!record || !state.home) return null;
  return (
    <Conversation
      key={`${conflictToken}:${initialStep}`}
      record={record}
      principal={state.home.role === "principal"}
    />
  );
}
