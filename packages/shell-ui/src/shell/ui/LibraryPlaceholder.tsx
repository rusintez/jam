import * as React from "react";

const CATALOG = [
  { name: "Sites", detail: "Static sites and deployed apps", glyph: "◎" },
  { name: "Skills", detail: "Reusable agent instructions", glyph: "✦" },
  { name: "Connectors", detail: "Gmail, Microsoft, and more", glyph: "◉" },
  { name: "Jam boards", detail: "Collaborative whiteboards", glyph: "▦" },
  { name: "Designs", detail: "HTML design canvases", glyph: "◇" },
  { name: "Files", detail: "Uploads and shared artifacts", glyph: "▤" },
  { name: "Mailboxes", detail: "Automated inboxes", glyph: "✉" },
  { name: "Vaults", detail: "Secrets injected into sandboxes", glyph: "⚿" },
  { name: "Computers", detail: "Fly Sprite desktop runtimes", glyph: "▣" },
];

export function LibraryPlaceholder() {
  return (
    <div className="shell-library-view">
      <header className="shell-page-header">
        <div>
          <p className="shell-eyebrow">Principal only</p>
          <h1>Library</h1>
          <span>
            Manage the resources your agents and teammates can use. Resource
            management arrives after the thread foundation.
          </span>
        </div>
        <span className="shell-soon-badge">Coming later</span>
      </header>
      <div className="shell-library-grid">
        {CATALOG.map(item => (
          <article className="shell-library-card" key={item.name}>
            <span className="shell-library-glyph" aria-hidden="true">
              {item.glyph}
            </span>
            <strong>{item.name}</strong>
            <span>{item.detail}</span>
          </article>
        ))}
      </div>
      <p className="shell-library-note">
        Members never get Library access; resources become visible to them only
        when you share them into a thread.
      </p>
    </div>
  );
}
