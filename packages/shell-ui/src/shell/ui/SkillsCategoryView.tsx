import * as React from "react";
import { useLocation } from "react-router-dom";
import type { ISkill, ISkillInput } from "@uikit/shell-api/contracts";
import { PlusIcon, SparklesIcon } from "lucide-react";
import type { IShellTransport } from "../transport/types";
import { SkillDialog } from "./SkillDialog";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

function SkillCard({ skill, onOpen }: { skill: ISkill; onOpen: () => void }) {
  return (
    <button type="button" className="shell-skill-card" onClick={onOpen}>
      <span className="shell-skill-card-head">
        <span className="shell-category-icon" aria-hidden="true">
          <SparklesIcon size={16} />
        </span>
        <strong>{skill.name}</strong>
        {skill.builtIn ? <span className="shell-pill">Built-in</span> : null}
      </span>
      <span className="shell-skill-card-description">{skill.description}</span>
      <span className="shell-skill-card-instructions">
        {skill.instructions}
      </span>
    </button>
  );
}

function NewSkillCard({ onNew }: { onNew: () => void }) {
  return (
    <button
      type="button"
      className="shell-library-card shell-workspace-add shell-skill-add"
      onClick={onNew}
    >
      <span className="shell-workspace-add-icon" aria-hidden="true">
        <PlusIcon size={15} />
      </span>
      <strong>New skill</strong>
      <span>Write reusable instructions for Breezy.</span>
    </button>
  );
}

const useSkillOperations = (
  transport: IShellTransport,
  workspaceId: string,
  onRefresh: () => void,
) => {
  const [error, setError] = React.useState("");
  const save = async (input: ISkillInput, skill?: ISkill) => {
    setError("");
    try {
      if (skill) {
        if (!transport.updateWorkspaceSkill) return "Updating is unavailable";
        await transport.updateWorkspaceSkill(workspaceId, skill.id, input);
      } else {
        if (!transport.createWorkspaceSkill) return "Creating is unavailable";
        await transport.createWorkspaceSkill(workspaceId, input);
      }
      onRefresh();
      return null;
    } catch (nextError) {
      return errorText(nextError);
    }
  };
  const archive = async (skill: ISkill) => {
    if (!transport.archiveWorkspaceSkill) return "Archiving is unavailable";
    try {
      await transport.archiveWorkspaceSkill(workspaceId, skill.id);
      onRefresh();
      return null;
    } catch (nextError) {
      return errorText(nextError);
    }
  };
  return { error, save, archive };
};

function SkillGrid({
  skills,
  onOpen,
  onNew,
}: {
  skills: ISkill[];
  onOpen: (skill: ISkill) => void;
  onNew: () => void;
}) {
  return (
    <div className="shell-library-grid">
      {skills.map(skill => (
        <SkillCard key={skill.id} skill={skill} onOpen={() => onOpen(skill)} />
      ))}
      <NewSkillCard onNew={onNew} />
    </div>
  );
}

function SkillEditor({
  editing,
  operations,
  onClose,
}: {
  editing: ISkill | "new" | null;
  operations: ReturnType<typeof useSkillOperations>;
  onClose: () => void;
}) {
  if (!editing) return null;
  const isNew = editing === "new";
  const readOnly = !isNew && editing.builtIn;
  return (
    <SkillDialog
      key={isNew ? "new" : editing.id}
      skill={isNew ? undefined : editing}
      readOnly={readOnly}
      onClose={onClose}
      onSave={input => operations.save(input, isNew ? undefined : editing)}
      onArchive={
        isNew || readOnly
          ? undefined
          : async () => {
              const result = await operations.archive(editing);
              if (!result) onClose();
              return result;
            }
      }
    />
  );
}

const useRequestedSkill = (
  skills: ISkill[] | null,
  requestedId: string | null,
) => {
  const [dismissed, setDismissed] = React.useState(false);
  const match =
    dismissed || !requestedId
      ? undefined
      : (skills ?? []).find(skill => skill.id === requestedId);
  return {
    requested: match ?? null,
    dismiss: () => setDismissed(true),
  };
};

type ISkillsCategoryViewProps = {
  transport: IShellTransport;
  workspaceId: string;
  skills: ISkill[] | null;
  loading: boolean;
  onRefresh: () => void;
};

export function SkillsCategoryView({
  transport,
  workspaceId,
  skills,
  loading,
  onRefresh,
}: ISkillsCategoryViewProps) {
  const location = useLocation();
  const requestedId = new URLSearchParams(location.search).get("skill");
  const [editing, setEditing] = React.useState<ISkill | "new" | null>(null);
  const operations = useSkillOperations(transport, workspaceId, onRefresh);
  const requested = useRequestedSkill(skills, requestedId);
  const open = (next: ISkill | "new") => {
    requested.dismiss();
    setEditing(next);
  };
  if (loading && !skills) {
    return (
      <div className="shell-workspace-loading">
        <span className="shell-spinner" aria-hidden="true" />
        Loading skills…
      </div>
    );
  }
  return (
    <div className="shell-skills-view">
      {operations.error ? (
        <p className="shell-form-error" role="alert">
          {operations.error}
        </p>
      ) : null}
      <SkillGrid
        skills={skills ?? []}
        onOpen={open}
        onNew={() => open("new")}
      />
      <SkillEditor
        editing={editing ?? requested.requested}
        operations={operations}
        onClose={() => {
          setEditing(null);
          requested.dismiss();
        }}
      />
    </div>
  );
}
