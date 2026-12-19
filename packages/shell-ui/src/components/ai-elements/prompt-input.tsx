import * as React from "react";
import {
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "cn";
import { SendIcon, SquareIcon, XIcon } from "lucide-react";

export type IPromptInputMessage = { text: string };
export type IPromptInputStatus =
  | "ready"
  | "submitted"
  | "streaming"
  | "error"
  | undefined;

export type IPromptInputProps = Omit<
  React.ComponentProps<"form">,
  "onSubmit"
> & {
  onSubmit?: (
    message: IPromptInputMessage,
    event: React.FormEvent<HTMLFormElement>,
  ) => void | Promise<void>;
};

export function PromptInput({
  className,
  onSubmit,
  children,
  ...props
}: IPromptInputProps) {
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const textarea = event.currentTarget.querySelector<HTMLTextAreaElement>(
      'textarea[name="message"]',
    );
    void onSubmit?.({ text: textarea?.value ?? "" }, event);
  };
  return (
    <form
      className={cn("ai-prompt-input", className)}
      onSubmit={handleSubmit}
      {...props}
    >
      {children}
    </form>
  );
}

export function PromptInputHeader({
  className,
  ...props
}: React.ComponentProps<typeof InputGroupAddon>) {
  return (
    <InputGroupAddon
      align="block-end"
      className={cn("ai-prompt-header order-first flex-wrap gap-1", className)}
      {...props}
    />
  );
}

export function PromptInputFooter({
  className,
  ...props
}: React.ComponentProps<typeof InputGroupAddon>) {
  return (
    <InputGroupAddon
      align="block-end"
      className={cn("ai-prompt-footer justify-between gap-1", className)}
      {...props}
    />
  );
}

export function PromptInputTools({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "ai-prompt-tools flex min-w-0 items-center gap-1",
        className,
      )}
      {...props}
    />
  );
}

export function PromptInputBody({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return <div className={cn("contents", className)} {...props} />;
}

const shouldSubmitOnEnter = (
  event: React.KeyboardEvent<HTMLTextAreaElement>,
  isComposing: boolean,
) => {
  if (event.key !== "Enter" || event.shiftKey) return false;
  return !isComposing && !event.nativeEvent.isComposing;
};

const submitTextareaForm = (textarea: HTMLTextAreaElement) => {
  const { form } = textarea;
  const submit = form?.querySelector<HTMLButtonElement>(
    'button[type="submit"]',
  );
  if (!form || submit?.disabled) return;
  form.requestSubmit();
};

export type IPromptInputTextareaProps = React.ComponentProps<
  typeof InputGroupTextarea
>;

export function PromptInputTextarea({
  onChange,
  onKeyDown,
  className,
  placeholder = "What would you like to know?",
  ...props
}: IPromptInputTextareaProps) {
  const [isComposing, setIsComposing] = React.useState(false);
  const handleKeyDown: React.KeyboardEventHandler<
    HTMLTextAreaElement
  > = event => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    if (!shouldSubmitOnEnter(event, isComposing)) return;
    event.preventDefault();
    submitTextareaForm(event.currentTarget);
  };
  return (
    <InputGroupTextarea
      className={cn("max-h-48 min-h-16", className)}
      name="message"
      onCompositionEnd={() => setIsComposing(false)}
      onCompositionStart={() => setIsComposing(true)}
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
      {...props}
      onChange={onChange}
    />
  );
}

export type IPromptInputButtonProps = React.ComponentProps<
  typeof InputGroupButton
> & {
  tooltip?: string;
};

export function PromptInputButton({
  variant = "ghost",
  className,
  size,
  tooltip,
  children,
  ...props
}: IPromptInputButtonProps) {
  const resolvedSize = size ?? "icon-sm";
  const button = (
    <InputGroupButton
      className={cn(className)}
      size={resolvedSize}
      type="button"
      variant={variant}
      {...props}
    >
      {children}
    </InputGroupButton>
  );
  if (!tooltip) return button;
  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent side="top">{tooltip}</TooltipContent>
    </Tooltip>
  );
}

const submitIconFor = (status: IPromptInputStatus) => {
  if (status === "submitted") return <Spinner />;
  if (status === "streaming") return <SquareIcon className="size-4" />;
  if (status === "error") return <XIcon className="size-4" />;
  return <SendIcon className="size-4" />;
};

export type IPromptInputSubmitProps = React.ComponentProps<
  typeof InputGroupButton
> & {
  status?: IPromptInputStatus;
  onStop?: () => void;
};

export function PromptInputSubmit({
  className,
  variant = "default",
  size = "icon-sm",
  status,
  onStop,
  onClick,
  children,
  ...props
}: IPromptInputSubmitProps) {
  const isGenerating = status === "submitted" || status === "streaming";
  const icon = submitIconFor(status);
  const handleClick: NonNullable<
    IPromptInputSubmitProps["onClick"]
  > = event => {
    if (isGenerating && onStop) {
      event.preventDefault();
      onStop();
      return;
    }
    onClick?.(event);
  };
  return (
    <InputGroupButton
      aria-label={isGenerating ? "Stop" : "Submit"}
      className={cn(className)}
      onClick={handleClick}
      size={size}
      type={isGenerating && onStop ? "button" : "submit"}
      variant={variant}
      {...props}
    >
      {children ?? icon}
    </InputGroupButton>
  );
}
