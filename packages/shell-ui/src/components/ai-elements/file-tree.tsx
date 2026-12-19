import * as React from "react";
import { cn } from "cn";
import {
  ChevronRightIcon,
  FileIcon,
  FolderIcon,
  FolderOpenIcon,
} from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

type IFileTreeContext = {
  expandedPaths: ReadonlySet<string>;
  togglePath: (path: string) => void;
  selectedPath?: string;
  onSelect?: (path: string) => void;
};

const FileTreeContext = React.createContext<IFileTreeContext>({
  expandedPaths: new Set(),
  togglePath: () => {},
});

export type IFileTreeProps = Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "onSelect"
> & {
  expanded?: ReadonlySet<string>;
  defaultExpanded?: ReadonlySet<string>;
  selectedPath?: string;
  onSelect?: (path: string) => void;
  onExpandedChange?: (expanded: Set<string>) => void;
};

export const FileTree = ({
  expanded: controlledExpanded,
  defaultExpanded = new Set(),
  selectedPath,
  onSelect,
  onExpandedChange,
  className,
  children,
  ...props
}: IFileTreeProps) => {
  const [internalExpanded, setInternalExpanded] =
    React.useState<ReadonlySet<string>>(defaultExpanded);
  const expandedPaths = controlledExpanded ?? internalExpanded;
  const togglePath = React.useCallback(
    (path: string) => {
      const next = new Set(expandedPaths);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      setInternalExpanded(next);
      onExpandedChange?.(next);
    },
    [expandedPaths, onExpandedChange],
  );
  const contextValue = React.useMemo(
    () => ({ expandedPaths, onSelect, selectedPath, togglePath }),
    [expandedPaths, onSelect, selectedPath, togglePath],
  );
  return (
    <FileTreeContext.Provider value={contextValue}>
      <div className={cn("ai-file-tree", className)} role="tree" {...props}>
        <div className="ai-file-tree-body">{children}</div>
      </div>
    </FileTreeContext.Provider>
  );
};

export type IFileTreeIconProps = React.HTMLAttributes<HTMLSpanElement>;

export const FileTreeIcon = ({
  className,
  children,
  ...props
}: IFileTreeIconProps) => (
  <span className={cn("ai-file-tree-icon", className)} {...props}>
    {children}
  </span>
);

export type IFileTreeNameProps = React.HTMLAttributes<HTMLSpanElement>;

export const FileTreeName = ({
  className,
  children,
  ...props
}: IFileTreeNameProps) => (
  <span className={cn("ai-file-tree-name", className)} {...props}>
    {children}
  </span>
);

export type IFileTreeFolderProps = React.HTMLAttributes<HTMLDivElement> & {
  path: string;
  name: string;
};

function FileTreeFolderRow({
  path,
  name,
  isExpanded,
  isSelected,
  onSelect,
}: {
  path: string;
  name: string;
  isExpanded: boolean;
  isSelected: boolean;
  onSelect?: (path: string) => void;
}) {
  return (
    <div
      className="ai-file-tree-row"
      data-selected={isSelected ? "true" : undefined}
      role="treeitem"
      tabIndex={0}
    >
      <CollapsibleTrigger
        className="ai-file-tree-chevron"
        aria-label={isExpanded ? `Collapse ${name}` : `Expand ${name}`}
      >
        <ChevronRightIcon
          data-open={isExpanded ? "true" : undefined}
          size={14}
          aria-hidden="true"
        />
      </CollapsibleTrigger>
      <button
        className="ai-file-tree-label"
        type="button"
        onClick={() => onSelect?.(path)}
      >
        <FileTreeIcon>
          {isExpanded ? (
            <FolderOpenIcon size={14} aria-hidden="true" />
          ) : (
            <FolderIcon size={14} aria-hidden="true" />
          )}
        </FileTreeIcon>
        <FileTreeName>{name}</FileTreeName>
      </button>
    </div>
  );
}

export const FileTreeFolder = ({
  path,
  name,
  className,
  children,
  ...props
}: IFileTreeFolderProps) => {
  const { expandedPaths, togglePath, selectedPath, onSelect } =
    React.useContext(FileTreeContext);
  const isExpanded = expandedPaths.has(path);
  return (
    <Collapsible open={isExpanded} onOpenChange={() => togglePath(path)}>
      <div className={cn("ai-file-tree-folder", className)} {...props}>
        <FileTreeFolderRow
          path={path}
          name={name}
          isExpanded={isExpanded}
          isSelected={selectedPath === path}
          onSelect={onSelect}
        />
        <CollapsibleContent>
          <div className="ai-file-tree-children">{children}</div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
};

export type IFileTreeFileProps = React.HTMLAttributes<HTMLDivElement> & {
  path: string;
  name: string;
  icon?: React.ReactNode;
};

export const FileTreeFile = ({
  path,
  name,
  icon,
  className,
  children,
  ...props
}: IFileTreeFileProps) => {
  const { selectedPath, onSelect } = React.useContext(FileTreeContext);
  const isSelected = selectedPath === path;
  const select = () => onSelect?.(path);
  return (
    <div
      className={cn("ai-file-tree-row ai-file-tree-file", className)}
      data-selected={isSelected ? "true" : undefined}
      role="treeitem"
      tabIndex={0}
      onClick={select}
      onKeyDown={event => {
        if (event.key === "Enter" || event.key === " ") select();
      }}
      {...props}
    >
      {children ?? (
        <>
          <span className="ai-file-tree-spacer" />
          <FileTreeIcon>
            {icon ?? <FileIcon size={14} aria-hidden="true" />}
          </FileTreeIcon>
          <FileTreeName>{name}</FileTreeName>
        </>
      )}
    </div>
  );
};

export type IFileTreeActionsProps = React.HTMLAttributes<HTMLDivElement>;

export const FileTreeActions = ({
  className,
  children,
  ...props
}: IFileTreeActionsProps) => (
  <div
    className={cn("ai-file-tree-actions", className)}
    onClick={event => event.stopPropagation()}
    onKeyDown={event => event.stopPropagation()}
    role="group"
    {...props}
  >
    {children}
  </div>
);
