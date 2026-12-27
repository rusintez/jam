declare const SHELL_BUILD_ID_VALUE: string;

export const SHELL_BUILD_ID =
  typeof SHELL_BUILD_ID_VALUE === "string" ? SHELL_BUILD_ID_VALUE : "dev";

export const SHELL_BUILD_LABEL = /^[0-9a-f]{40}$/i.test(SHELL_BUILD_ID)
  ? SHELL_BUILD_ID.slice(0, 7)
  : SHELL_BUILD_ID;
