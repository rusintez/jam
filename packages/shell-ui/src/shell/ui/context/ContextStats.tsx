import * as React from "react";
import type { StateOf } from "@ui-sdk/core";
import type { ITokenUsage } from "@uikit/shell-api/contracts";
import {
  Context,
  ContextCacheUsage,
  ContextContentBody,
  ContextContentFooter,
  ContextContentHeader,
  ContextInputUsage,
  ContextOutputUsage,
  ContextReasoningUsage,
} from "@/components/ai-elements/context";
import { modelLabelOf } from "../../engine/models";
import { shell } from "../../shell";

type ShellState = StateOf<typeof shell, "root">;

const latestUsage = (state: ShellState): ITokenUsage | undefined =>
  state.snapshot?.runs.toReversed().find(run => run.usage !== undefined)?.usage;

function UsageBreakdown({ usage }: { usage?: ITokenUsage }) {
  if (!usage) {
    return (
      <p className="shell-context-stats-empty">
        Run stats appear after Astra replies.
      </p>
    );
  }
  return (
    <>
      <ContextInputUsage />
      <ContextOutputUsage />
      <ContextReasoningUsage />
      <ContextCacheUsage />
    </>
  );
}

export function ContextStats({ state }: { state: ShellState }) {
  const snapshot = state.snapshot;
  if (!snapshot) return null;
  const usage = latestUsage(state);
  const maxTokens = usage?.contextWindow ?? 1_000_000;
  const windowLabel = new Intl.NumberFormat("en-US", {
    notation: "compact",
  }).format(maxTokens);
  const modelId = modelLabelOf(usage?.modelId ?? snapshot.thread.modelId);
  return (
    <Context
      usedTokens={usage?.totalTokens ?? 0}
      maxTokens={maxTokens}
      usage={usage}
      modelId={modelId}
    >
      <section className="shell-context-section shell-context-stats">
        <div className="shell-context-section-head">
          <div className="shell-context-section-title">
            <h3>Stats</h3>
          </div>
          <span>{windowLabel} window</span>
        </div>
        <div className="shell-context-stats-card">
          <ContextContentHeader className="shell-context-usage-header" />
          <ContextContentBody className="shell-context-usage-body">
            <UsageBreakdown usage={usage} />
          </ContextContentBody>
          <ContextContentFooter className="shell-context-usage-footer" />
        </div>
      </section>
    </Context>
  );
}
