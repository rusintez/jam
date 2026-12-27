import { execFileSync } from "node:child_process";
import { Changelog, defineConfig } from "vocs/config";

const githubToken = () => {
  const fromEnv = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  if (fromEnv) return fromEnv;
  try {
    return execFileSync("gh", ["auth", "token"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return undefined;
  }
};

export default defineConfig({
  title: "Breezy Docs",
  description:
    "Feature and capability atlas for Breezy v5: UX surfaces, UI layers, backend components, agent tools, MCP, storage, and operations.",
  basePath: "/docs",
  baseUrl: "https://breezy.zsx.app",
  renderStrategy: "full-static",
  changelog: Changelog.github({
    repo: "brzy-dev/v5",
    token: githubToken(),
  }),
  topNav: [
    {
      text: "Open Breezy",
      link: "https://breezy.zsx.app",
      external: true,
    },
    {
      text: "v5 repository",
      link: "https://github.com/brzy-dev/v5",
      external: true,
    },
  ],
  sidebar: [
    { text: "Overview", link: "/" },
    { text: "Changelog", link: "/changelog" },
    {
      text: "UX surfaces",
      collapsed: false,
      items: [
        { text: "Surfaces & navigation", link: "/ux/surfaces" },
        { text: "Threads, chat & agent runs", link: "/ux/threads" },
        { text: "Library, Drive & Studio", link: "/ux/library-drive-studio" },
        { text: "Settings, auth & invites", link: "/ux/settings-auth" },
        { text: "Mobile & PWA", link: "/ux/mobile-pwa" },
      ],
    },
    {
      text: "Component layers",
      collapsed: false,
      items: [
        { text: "System architecture", link: "/layers/architecture" },
        { text: "shell-ui frontend", link: "/layers/shell-ui" },
        { text: "shell-api backend", link: "/layers/shell-api" },
        {
          text: "Contracts, transport & events",
          link: "/layers/contracts-transport",
        },
        { text: "Agent runtime & tools", link: "/layers/agent-tools" },
        { text: "MCP server & CoS tools", link: "/layers/mcp" },
      ],
    },
    {
      text: "Reference",
      collapsed: false,
      items: [
        {
          text: "Feature & capability matrix",
          link: "/reference/feature-matrix",
        },
        { text: "HTTP API", link: "/reference/http-api" },
        { text: "WebSocket protocol", link: "/reference/ws-protocol" },
        { text: "Data, storage & bindings", link: "/reference/data-storage" },
        { text: "Packages & repo map", link: "/reference/packages" },
        { text: "Roadmap, gaps & operations", link: "/reference/roadmap-ops" },
        { text: "Glossary", link: "/reference/glossary" },
      ],
    },
  ],
});
