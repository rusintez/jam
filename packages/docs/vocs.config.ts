import { defineConfig } from "vocs/config";

export default defineConfig({
  title: "Breezy Internal Docs",
  description:
    "Internal feature and capability atlas for Breezy v5: UX surfaces, UI layers, backend components, agent tools, MCP, storage, and operations.",
  topNav: [
    {
      text: "v5 repository",
      link: "https://github.com/brzy-dev/v5",
      external: true,
    },
  ],
  sidebar: [
    { text: "Overview", link: "/" },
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
