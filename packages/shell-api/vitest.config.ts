import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json"],
      include: ["src/**/*.ts"],
      exclude: [
        "src/index.ts",
        "src/env.ts",
        "src/workspace/**",
        "src/thread/**",
        "src/cos/**",
        "src/computers/**",
        "src/routes/**",
        "src/connect/**",
        "src/db/**",
        "src/auth/middleware.ts",
        "src/auth/oauth.ts",
        "src/auth/google.ts",
        "src/accounts/**",
        "src/sandboxes/**",
        "src/mcp/**",
        "src/files/**",
        "src/push/**",
        "src/workspaces/**",
        "src/artifacts/**",
        "src/style-guides/**",
        "src/sites/**",
      ],
      thresholds: {
        statements: 85,
        branches: 75,
        functions: 85,
        lines: 85,
      },
    },
  },
});
