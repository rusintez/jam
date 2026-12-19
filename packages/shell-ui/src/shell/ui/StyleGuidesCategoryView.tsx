import * as React from "react";
import type {
  IProjectStyleGuide,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import { FileTextIcon } from "lucide-react";
import type { IShellTransport } from "../transport/types";
import { StyleGuideDialog } from "./style-guide/StyleGuideDialog";

function StyleGuideCard({
  project,
  guide,
  onOpen,
}: {
  project: IWorkspaceHome["projects"][number];
  guide: IProjectStyleGuide | undefined;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="shell-library-card shell-library-card-button"
      onClick={onOpen}
    >
      <span className="shell-library-glyph" aria-hidden="true">
        <FileTextIcon size={16} />
      </span>
      <strong>{guide?.name ?? "DESIGN.md"}</strong>
      <span>
        {project.name} · {guide ? "Configured" : "Not set"}
      </span>
    </button>
  );
}

function ProjectStyleGuideDialog({
  home,
  project,
  transport,
  canEdit,
  onClose,
}: {
  home: IWorkspaceHome;
  project: IWorkspaceHome["projects"][number];
  transport: IShellTransport;
  canEdit: boolean;
  onClose: () => void;
}) {
  return (
    <StyleGuideDialog
      key={project.id}
      transport={transport}
      workspaceId={home.workspace.id}
      projectId={project.id}
      projectName={project.name}
      canEdit={canEdit}
      onClose={onClose}
    />
  );
}

function StyleGuideGrid({
  projects,
  guides,
  onOpen,
}: {
  projects: IWorkspaceHome["projects"];
  guides: IProjectStyleGuide[] | null;
  onOpen: (projectId: string) => void;
}) {
  return (
    <div className="shell-library-grid">
      {projects.map(project => (
        <StyleGuideCard
          key={project.id}
          project={project}
          guide={guides?.find(guide => guide.projectId === project.id)}
          onOpen={() => onOpen(project.id)}
        />
      ))}
    </div>
  );
}

type IStyleGuidesCategoryViewProps = {
  home: IWorkspaceHome;
  guides: IProjectStyleGuide[] | null;
  loading: boolean;
  transport: IShellTransport;
  canEdit: boolean;
  onRefresh: () => void;
};

export function StyleGuidesCategoryView({
  home,
  guides,
  loading,
  transport,
  canEdit,
  onRefresh,
}: IStyleGuidesCategoryViewProps) {
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const projects = home.projects;
  const selected = projects.find(project => project.id === selectedId);
  if (loading) {
    return <p className="shell-library-empty">Loading style guides…</p>;
  }
  if (projects.length === 0) {
    return (
      <p className="shell-library-empty">
        No projects yet. Create a project in the sidebar to add a DESIGN.md
        style guide.
      </p>
    );
  }
  return (
    <>
      <StyleGuideGrid
        projects={projects}
        guides={guides}
        onOpen={setSelectedId}
      />
      {selected ? (
        <ProjectStyleGuideDialog
          home={home}
          project={selected}
          transport={transport}
          canEdit={canEdit}
          onClose={() => {
            setSelectedId(null);
            onRefresh();
          }}
        />
      ) : null}
    </>
  );
}
