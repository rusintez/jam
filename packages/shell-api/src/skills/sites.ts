import { manifest, type SkillSource } from "agents/skills";

const BODY = `# Exposing Sites

Use this skill whenever the user wants a running app, API, dev server, or WebSocket server in the sandbox reachable from the internet at a public URL like \`https://<slug>.breezy.zsx.app\`.

## Workflow

1. Build or start the server in the sandbox. Bind it to \`0.0.0.0\` (or \`127.0.0.1\`) and pick a port >= 1024.
   - Avoid ports 8080 (desktop) and 18080 (site portal).
   - Examples: \`python3 -m http.server 3000 --bind 0.0.0.0\`, Vite \`--host 0.0.0.0 --port 5173\`, Next \`next dev -H 0.0.0.0 -p 3000\`.
2. Verify the server responds locally inside the sandbox with \`curl -fsS http://127.0.0.1:<port>/\`.
3. Call the \`expose_port\` tool with \`port\` and optionally \`slug\` and \`title\`. It returns the public URL \`https://<slug>.breezy.zsx.app/\`.
4. Each port gets its own subdomain. For multiple services (frontend + API), start both and expose each port separately.
5. Use \`list_sites\` to see exposures in the thread and \`remove_site\` to remove one. Removing a site does not stop the server.

## Important behavior

- Only the workspace principal can expose or remove public sites.
- Live sites proxy to the running process, unlike \`publish_artifact\` which snapshots static files into R2. Use \`expose_port\` for servers that need to keep running (SSR, APIs, WebSockets); use \`publish_artifact\` for static sites that should be versioned and reviewable in Studio.
- The site proxy terminates HTTP/HTTPS + WebSocket. Raw TCP/UDP ports are not exposed.
- Services in the sandbox may cold-start; keep the app running as a Sprite service if it must survive pauses. If the user wants the site to persist across sandbox restarts, create/run the app as a Sprite service (the runtime restarts services on wake).
- Vite/dev servers may reject unknown hosts: configure \`allowedHosts\` for \`*.breezy.zsx.app\` or set \`__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS\`.
- The app sees the external \`Host\` and \`X-Forwarded-Host\`; do not hardcode localhost in generated links.
- Never expose secrets, databases, or debug endpoints publicly.`;

export const sitesSkillSource = (): SkillSource =>
  manifest({
    id: "shell:sites",
    skills: [
      {
        name: "expose-sites",
        description:
          "Expose HTTP/WebSocket servers running on sandbox ports as public subdomain sites with expose_port.",
        body: BODY,
        license: "MIT",
        metadata: { source: "Shell", author: "Shell" },
        resources: [],
      },
    ],
  });
