import * as React from "react";
import { ArrowUpIcon, WandSparklesIcon } from "lucide-react";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import type {
  ISetupPrompt,
  IProfile,
  ISetupHelp,
} from "@uikit/shell-api/contracts";
import { localWriting } from "../../engine/setup-conversation";
import { useOnboarding } from "./OnboardingProvider";

export const useWritingHelp = () => {
  const { transport, state } = useOnboarding();
  const workspace = state.home?.workspace.id;
  return async (input: ISetupHelp) => {
    if (!workspace || !transport.assistSetup) return null;
    return transport.assistSetup(workspace, input).catch(() => null);
  };
};

type IProps = {
  profile: IProfile;
  prompt: ISetupPrompt;
  onReply: (value: string) => Promise<void>;
  onSkip: () => void;
  shortcuts: React.ReactNode;
};
const useReply = ({ profile, prompt, onReply }: IProps) => {
  const help = useWritingHelp();
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const [text, setText] = React.useState("");
  const [previous, setPrevious] = React.useState<string | null>(null);
  const [writing, setWriting] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const insert = (value: string) => {
    setPrevious(text);
    setText(value);
    requestAnimationFrame(() => ref.current?.focus());
  };
  const write = async () => {
    setWriting(true);
    const result = await help({
      mode: "write",
      field: prompt.field,
      profile,
      text,
    });
    setWriting(false);
    insert(
      result && "reply" in result ? result.reply : localWriting(prompt, text),
    );
  };
  const send = async () => {
    if (!text.trim() || sending || writing) return;
    setSending(true);
    try {
      await onReply(text.trim());
    } finally {
      setSending(false);
    }
  };
  return {
    ref,
    text,
    setText,
    previous,
    setPrevious,
    insert,
    write,
    writing,
    sending,
    send,
  };
};

function WritingActions({ form }: { form: ReturnType<typeof useReply> }) {
  return (
    <div className="setup-compose-actions">
      <Button variant="ghost" onClick={() => void form.write()}>
        <WandSparklesIcon />
        {form.writing
          ? "Drafting…"
          : form.text.trim()
            ? "Polish my reply"
            : "Help me write"}
      </Button>
      {form.previous !== null && (
        <Button
          variant="ghost"
          onClick={() => {
            form.setText(form.previous ?? "");
            form.setPrevious(null);
            form.ref.current?.focus();
          }}
        >
          Undo
        </Button>
      )}
      <Button
        className="ml-auto"
        variant="default"
        size="icon"
        aria-label="Send reply"
        disabled={!form.text.trim()}
        onClick={() => void form.send()}
      >
        <ArrowUpIcon />
      </Button>
    </div>
  );
}

function Pending({ text }: { text: string }) {
  return (
    <>
      <p className="setup-user">{text}</p>
      <p role="status">
        <Shimmer>Thinking…</Shimmer>
      </p>
    </>
  );
}
export function ReplyComposer(props: IProps) {
  const form = useReply(props);
  const { busy } = useOnboarding();
  if (form.sending) return <Pending text={form.text} />;
  return (
    <fieldset className="setup-compose" disabled={busy || form.writing}>
      {!form.text && (
        <button
          type="button"
          className="setup-example"
          onClick={() => form.insert(props.prompt.example)}
        >
          <span>Try this draft</span>
          {props.prompt.example}
        </button>
      )}
      <div className="setup-input">
        <textarea
          aria-label="Reply to Breezy"
          rows={2}
          maxLength={500}
          ref={form.ref}
          value={form.text}
          placeholder="A few words are enough…"
          onChange={e => form.setText(e.target.value)}
          onKeyDown={e => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing)
              return;
            e.preventDefault();
            void form.send();
          }}
        />
        <WritingActions form={form} />
      </div>
      {!form.text.trim() && <ReplyAlternatives {...props} />}
    </fieldset>
  );
}

function ReplyAlternatives({ prompt, shortcuts, onSkip }: IProps) {
  if (prompt.field !== "goal")
    return (
      <Button variant="ghost" onClick={onSkip}>
        That’s enough for now
      </Button>
    );
  return (
    <div className="setup-options">
      {shortcuts}
      <Button variant="ghost" onClick={onSkip}>
        Skip personalization
      </Button>
    </div>
  );
}
