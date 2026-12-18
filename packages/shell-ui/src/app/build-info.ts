declare const SHELL_BUILD_ID_VALUE: string;

export const SHELL_BUILD_ID =
  typeof SHELL_BUILD_ID_VALUE === "string" ? SHELL_BUILD_ID_VALUE : "dev";
