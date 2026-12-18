import * as React from "react";

export type IApprovalActions = {
  enabled: boolean;
  resolve: (
    approvalId: string,
    decision: "approved" | "denied",
    reason?: string,
  ) => Promise<void>;
};

const defaultActions: IApprovalActions = {
  enabled: false,
  resolve: async () => {
    throw new Error("Approvals are unavailable");
  },
};

export const ApprovalActionsContext =
  React.createContext<IApprovalActions>(defaultActions);

export const useApprovalActions = () =>
  React.useContext(ApprovalActionsContext);
