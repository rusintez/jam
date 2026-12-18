import { acceptedContent, inputRequired } from "@modelcontextprotocol/server";
import { z } from "zod";
import { approvalArgsPreview, approvalPolicyFor } from "../thread/approvals";

export type IClientApprovalContext = {
  mcpReq?: { inputResponses?: Record<string, unknown> };
};

const approvalConfirmSchema = z.object({ approve: z.boolean() });

export const mcpApprovalGate = (
  toolName: string,
  input: unknown,
  ctx: IClientApprovalContext,
) => {
  const policy = approvalPolicyFor(toolName);
  if (!policy) return null;
  const responses = ctx?.mcpReq?.inputResponses;
  const confirmed = acceptedContent(
    responses,
    "confirm",
    approvalConfirmSchema,
  );
  if (confirmed?.approve === true) return null;
  if (responses && Object.keys(responses).length > 0) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: `${policy.title} was not approved.`,
        },
      ],
    };
  }
  return inputRequired({
    inputRequests: {
      confirm: inputRequired.elicit({
        message: `${policy.title}: ${policy.description}\n\nArguments:\n${approvalArgsPreview(input)}`,
        requestedSchema: approvalConfirmSchema,
      }),
    },
  });
};
