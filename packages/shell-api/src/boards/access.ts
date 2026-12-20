export type IBoardGrant = {
  write: boolean;
  readOnly: boolean;
};

export const boardRoleForGrants = (
  isPrincipal: boolean,
  grants: readonly IBoardGrant[],
): "owner" | "editor" | "viewer" | null => {
  if (isPrincipal) return "owner";
  if (grants.length === 0) return null;
  return grants.some(grant => grant.write && !grant.readOnly)
    ? "editor"
    : "viewer";
};

export const parseBoardLinkGrant = (json: string): IBoardGrant => {
  try {
    const value = JSON.parse(json) as { write?: boolean };
    return { write: value.write === true, readOnly: false };
  } catch {
    return { write: false, readOnly: false };
  }
};
