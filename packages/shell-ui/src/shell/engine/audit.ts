export type IAuditCategory = {
  value: string;
  label: string;
};

export const AUDIT_CATEGORIES: IAuditCategory[] = [
  { value: "", label: "All activity" },
  { value: "artifact.", label: "Artifacts" },
  { value: "board.", label: "Boards" },
  { value: "site.", label: "Sites" },
  { value: "thread.", label: "Threads" },
  { value: "project.", label: "Projects" },
  { value: "resource.", label: "Resources" },
  { value: "workspace.", label: "Accounts" },
  { value: "sandbox.", label: "Sandboxes" },
  { value: "file.", label: "Files" },
  { value: "invite.", label: "Invites" },
  { value: "approval.", label: "Approvals" },
  { value: "google.", label: "Google Workspace" },
  { value: "microsoft.", label: "Microsoft 365" },
  { value: "account.", label: "Account membership" },
];

export const AUDIT_KIND_LABELS: Record<string, string> = {
  "account.member_removed": "Removed member from account",
  "artifact.comment_created": "Added artifact comment",
  "artifact.comment_updated": "Updated artifact comment",
  "board.comment_created": "Added board comment",
  "board.comment_updated": "Updated board comment",
  "board.comment_deleted": "Deleted board comment",
  "artifact.deleted": "Deleted artifact",
  "approval.approved": "Approved action",
  "google.connected": "Connected Google Workspace",
  "google.disconnected": "Disconnected Google Workspace",
  "microsoft.connected": "Connected Microsoft 365",
  "microsoft.disconnected": "Disconnected Microsoft 365",
  "approval.cancelled": "Cancelled approval",
  "approval.denied": "Denied action",
  "approval.expired": "Expired approval",
  "workspace.approval_policy_updated": "Updated approval policy",
  "artifact.published": "Published artifact",
  "artifact.renamed": "Renamed artifact",
  "file.uploaded": "Uploaded file",
  "invite.created": "Created invite",
  "invite.revoked": "Revoked invite",
  "project.created": "Created project",
  "project.deleted": "Deleted project",
  "project.renamed": "Renamed project",
  "project.updated": "Updated project",
  "project.style_guide_cleared": "Cleared project style guide",
  "project.style_guide_updated": "Updated project style guide",
  "workspace.style_guide_cleared": "Cleared company style guide",
  "workspace.style_guide_updated": "Updated company style guide",
  "resource.created": "Created resource",
  "resource.deleted": "Deleted resource",
  "resource.updated": "Updated resource",
  "sandbox.created": "Created workspace environment",
  "site.created": "Published site",
  "site.deleted": "Deleted site",
  "site.updated": "Updated site",
  "thread.created": "Created thread",
  "thread.deleted": "Deleted thread",
  "thread.member_added": "Added thread member",
  "thread.member_removed": "Removed thread member",
  "thread.message_sent": "Sent thread message",
  "thread.resource_linked": "Linked resource to thread",
  "thread.resource_unlinked": "Unlinked resource from thread",
  "thread.model_updated": "Updated thread model",
  "thread.plan_proposed": "Proposed plan",
  "thread.plan_approved": "Approved plan",
  "thread.plan_rejected": "Rejected plan",
  "thread.plan_step_updated": "Updated plan step",
  "thread.updated": "Updated thread",
  "workspace.created": "Created account",
  "workspace.deleted": "Deleted account",
  "workspace.image_removed": "Removed account image",
  "workspace.image_updated": "Updated account image",
  "workspace.model_updated": "Updated account model",
  "workspace.renamed": "Renamed account",
};

export const auditLabel = (kind: string) => {
  const known = AUDIT_KIND_LABELS[kind];
  if (known) return known;
  const words = kind.replace(/[._]/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Activity";
};
