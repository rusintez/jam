import * as React from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

export type IConfirmationApproval = {
  id: string;
  approved?: boolean;
  reason?: string;
};

export type IConfirmationState =
  | "input-streaming"
  | "input-available"
  | "approval-requested"
  | "approval-responded"
  | "output-available"
  | "output-error"
  | "output-denied";

type IConfirmationContext = {
  approval: IConfirmationApproval | undefined;
  state: IConfirmationState;
};

const ConfirmationContext = React.createContext<IConfirmationContext | null>(
  null,
);

const useConfirmation = () => {
  const context = React.useContext(ConfirmationContext);
  if (!context) {
    throw new Error("Confirmation components must be used within Confirmation");
  }
  return context;
};

export type IConfirmationProps = React.ComponentProps<typeof Alert> & {
  approval?: IConfirmationApproval;
  state: IConfirmationState;
};

export function Confirmation({
  className,
  approval,
  state,
  ...props
}: IConfirmationProps) {
  const contextValue = React.useMemo(
    () => ({ approval, state }),
    [approval, state],
  );
  if (!approval || state === "input-streaming" || state === "input-available") {
    return null;
  }
  return (
    <ConfirmationContext.Provider value={contextValue}>
      <Alert className={cn("flex flex-col gap-2", className)} {...props} />
    </ConfirmationContext.Provider>
  );
}

export function ConfirmationTitle({
  className,
  ...props
}: React.ComponentProps<typeof AlertDescription>) {
  return <AlertDescription className={cn("inline", className)} {...props} />;
}

export function ConfirmationRequest({
  children,
}: {
  children?: React.ReactNode;
}) {
  const { state } = useConfirmation();
  if (state !== "approval-requested") return null;
  return children;
}

export function ConfirmationAccepted({
  children,
}: {
  children?: React.ReactNode;
}) {
  const { approval, state } = useConfirmation();
  const settled =
    state === "approval-responded" ||
    state === "output-denied" ||
    state === "output-available";
  if (!approval?.approved || !settled) return null;
  return children;
}

export function ConfirmationRejected({
  children,
}: {
  children?: React.ReactNode;
}) {
  const { approval, state } = useConfirmation();
  const settled =
    state === "approval-responded" ||
    state === "output-denied" ||
    state === "output-available";
  if (approval?.approved !== false || !settled) return null;
  return children;
}

export function ConfirmationActions({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const { state } = useConfirmation();
  if (state !== "approval-requested") return null;
  return (
    <div
      className={cn("flex items-center justify-end gap-2 self-end", className)}
      {...props}
    />
  );
}

export function ConfirmationAction(props: React.ComponentProps<typeof Button>) {
  return <Button className="h-8 px-3 text-sm" type="button" {...props} />;
}
