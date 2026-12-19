import * as React from "react";
import { cn } from "cn";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export type IModelSelectorProps = React.ComponentProps<typeof Dialog>;

export const ModelSelector = (props: IModelSelectorProps) => (
  <Dialog {...props} />
);

export type IModelSelectorTriggerProps = React.ComponentProps<
  typeof DialogTrigger
>;

export const ModelSelectorTrigger = (props: IModelSelectorTriggerProps) => (
  <DialogTrigger {...props} />
);

export type IModelSelectorContentProps = React.ComponentProps<
  typeof DialogContent
> & {
  title?: React.ReactNode;
};

export const ModelSelectorContent = ({
  className,
  children,
  title = "Model Selector",
  ...props
}: IModelSelectorContentProps) => (
  <DialogContent
    aria-describedby={undefined}
    className={cn("ai-model-selector-content", className)}
    showCloseButton={false}
    {...props}
  >
    <DialogTitle className="sr-only">{title}</DialogTitle>
    <Command className="ai-model-selector-command">{children}</Command>
  </DialogContent>
);

export type IModelSelectorDialogProps = React.ComponentProps<
  typeof CommandDialog
>;

export const ModelSelectorDialog = (props: IModelSelectorDialogProps) => (
  <CommandDialog {...props} />
);

export type IModelSelectorInputProps = React.ComponentProps<
  typeof CommandInput
>;

export const ModelSelectorInput = ({
  className,
  ...props
}: IModelSelectorInputProps) => (
  <CommandInput
    className={cn("ai-model-selector-input", className)}
    {...props}
  />
);

export type IModelSelectorListProps = React.ComponentProps<typeof CommandList>;

export const ModelSelectorList = (props: IModelSelectorListProps) => (
  <CommandList {...props} />
);

export type IModelSelectorEmptyProps = React.ComponentProps<
  typeof CommandEmpty
>;

export const ModelSelectorEmpty = (props: IModelSelectorEmptyProps) => (
  <CommandEmpty {...props} />
);

export type IModelSelectorGroupProps = React.ComponentProps<
  typeof CommandGroup
>;

export const ModelSelectorGroup = (props: IModelSelectorGroupProps) => (
  <CommandGroup {...props} />
);

export type IModelSelectorItemProps = React.ComponentProps<typeof CommandItem>;

export const ModelSelectorItem = (props: IModelSelectorItemProps) => (
  <CommandItem {...props} />
);

export type IModelSelectorShortcutProps = React.ComponentProps<
  typeof CommandShortcut
>;

export const ModelSelectorShortcut = (props: IModelSelectorShortcutProps) => (
  <CommandShortcut {...props} />
);

export type IModelSelectorSeparatorProps = React.ComponentProps<
  typeof CommandSeparator
>;

export const ModelSelectorSeparator = ({
  className,
  ...props
}: IModelSelectorSeparatorProps) => (
  <CommandSeparator
    className={cn("ai-model-selector-separator", className)}
    {...props}
  />
);

export type IModelSelectorLogoProps = React.ComponentProps<"span"> & {
  provider: string;
};

export const ModelSelectorLogo = ({
  provider,
  className,
  ...props
}: IModelSelectorLogoProps) => (
  <span
    aria-hidden="true"
    className={cn("ai-model-logo", className)}
    title={provider}
    {...props}
  >
    {provider === "deepseek" ? "DS" : provider.slice(0, 2).toUpperCase()}
  </span>
);

export type IModelSelectorLogoGroupProps = React.ComponentProps<"div">;

export const ModelSelectorLogoGroup = ({
  className,
  ...props
}: IModelSelectorLogoGroupProps) => (
  <div className={cn("ai-model-logo-group", className)} {...props} />
);

export type IModelSelectorNameProps = React.ComponentProps<"span">;

export const ModelSelectorName = ({
  className,
  ...props
}: IModelSelectorNameProps) => (
  <span className={cn("ai-model-name", className)} {...props} />
);
