import * as React from "react";
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireError,
  QuestionnaireItem,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@/components/ui/questionnaire";

export type IApprovalDecision = "approved" | "denied";

const DECISION_DESCRIPTION =
  "Select a decision, then submit. Breezy is waiting for your response.";

const DECISION_CHOICES = [
  {
    value: "approved",
    label: "Approve",
    description: "Allow this step to run.",
  },
  {
    value: "denied",
    label: "Deny",
    description: "Block this step.",
  },
] as const;

const useApprovalSubmit = (
  onResolve: (decision: IApprovalDecision) => Promise<void> | void,
) => {
  const [pending, setPending] = React.useState<IApprovalDecision | null>(null);
  const [error, setError] = React.useState("");
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const choice = new FormData(event.currentTarget).get("decision");
    if (choice !== "approved" && choice !== "denied") return;
    setPending(choice);
    setError("");
    void Promise.resolve(onResolve(choice))
      .catch(cause => {
        setError(
          cause instanceof Error ? cause.message : "Could not resolve approval",
        );
      })
      .finally(() => setPending(null));
  };
  return { pending, error, submit };
};

function ApprovalChoices() {
  return (
    <QuestionnaireChoices>
      {DECISION_CHOICES.map(choice => (
        <QuestionnaireChoice key={choice.value} value={choice.value}>
          <span className="font-medium">{choice.label}</span>
          <QuestionnaireChoiceDescription>
            {choice.description}
          </QuestionnaireChoiceDescription>
        </QuestionnaireChoice>
      ))}
    </QuestionnaireChoices>
  );
}

type IApprovalQuestionnaireProps = {
  prompt: string;
  description?: string;
  onResolve: (decision: IApprovalDecision) => Promise<void> | void;
};

export function ApprovalQuestionnaire({
  prompt,
  description = DECISION_DESCRIPTION,
  onResolve,
}: IApprovalQuestionnaireProps) {
  const { pending, error, submit } = useApprovalSubmit(onResolve);
  const items = [
    {
      name: "decision",
      required: true,
      prompt,
      description,
      choices: DECISION_CHOICES,
    },
  ] as const;
  const submitLabel = pending
    ? pending === "approved"
      ? "Approving..."
      : "Denying..."
    : "Submit decision";
  return (
    <>
      <Questionnaire
        items={items}
        className="shell-approval-questionnaire"
        onSubmit={submit}
      >
        <QuestionnaireItem name="decision" required>
          <QuestionnaireTitle>{prompt}</QuestionnaireTitle>
          <QuestionnaireDescription>{description}</QuestionnaireDescription>
          <ApprovalChoices />
          <QuestionnaireError />
        </QuestionnaireItem>
        <QuestionnaireActions>
          <QuestionnaireSubmit disabled={Boolean(pending)}>
            {submitLabel}
          </QuestionnaireSubmit>
        </QuestionnaireActions>
      </Questionnaire>
      {error ? (
        <p className="shell-approval-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
