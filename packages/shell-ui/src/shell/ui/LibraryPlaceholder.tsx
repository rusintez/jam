import * as React from "react";
import {
  FileTextIcon,
  GlobeIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  MailIcon,
  MonitorIcon,
  PaletteIcon,
  PlugIcon,
  SparklesIcon,
  type LucideIcon,
} from "lucide-react";

const CATALOG: Array<{
  name: string;
  detail: string;
  icon: LucideIcon;
}> = [
  { name: "Sites", detail: "Static sites and deployed apps", icon: GlobeIcon },
  {
    name: "Skills",
    detail: "Reusable agent instructions",
    icon: SparklesIcon,
  },
  {
    name: "Connectors",
    detail: "Gmail, Microsoft, and more",
    icon: PlugIcon,
  },
  {
    name: "Jam boards",
    detail: "Collaborative whiteboards",
    icon: LayoutDashboardIcon,
  },
  { name: "Designs", detail: "HTML design canvases", icon: PaletteIcon },
  {
    name: "Files",
    detail: "Uploads and shared artifacts",
    icon: FileTextIcon,
  },
  {
    name: "Mailboxes",
    detail: "Automated inboxes",
    icon: MailIcon,
  },
  {
    name: "Vaults",
    detail: "Secrets injected into sandboxes",
    icon: KeyRoundIcon,
  },
  {
    name: "Computers",
    detail: "Fly Sprite desktop runtimes",
    icon: MonitorIcon,
  },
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
        {CATALOG.map(item => {
          const Icon = item.icon;
          return (
            <article className="shell-library-card" key={item.name}>
              <span className="shell-library-glyph" aria-hidden="true">
                <Icon size={16} />
              </span>
              <strong>{item.name}</strong>
              <span>{item.detail}</span>
            </article>
          );
        })}
      </div>
      <p className="shell-library-note">
        Members never get Library access; resources become visible to them only
        when you share them into a thread.
      </p>
    </div>
  );
}
