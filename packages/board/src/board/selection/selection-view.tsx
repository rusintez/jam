import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board, type BoardResizeHandle } from "../board";
import {
  COLORS,
  FONT_SIZE_OPTIONS,
  FONT_SIZES,
  SHAPE_SOLID_COLOR_IDS,
  SHAPE_TINT_COLOR_IDS,
  STICKER_COLOR_IDS,
  TEXT_COLORS,
  TEXT_COLOR_IDS,
  alignOf,
  canChangeFontSize,
  colorPaletteForObjects,
  fontSizeOf,
  isShapeColor,
  isTextColor,
  type ColorId,
  type FontSize,
  type TextColorId,
} from "../model";
import { BoardSelection } from "../parts";
import { CODE_LANGUAGES, currentCodeElement, languageFromClass } from "../code";
import { normalizeLinkUrl } from "../link-url";
import { toggleToolbarMenu, type ToolbarMenu } from "../toolbar-menu";
import { CodeIcon, DuplicateIcon, LinkIcon, TrashIcon } from "../icons/icons";
import { Icon } from "../icons/icons";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;

/* Moved legacy selection toolbar; split its menus in a follow-up. */
/* oxlint-disable complexity, max-lines-per-function */
export const ARRANGE_OPTIONS = [
  { mode: "left" as const, label: "Align left" },
  { mode: "center" as const, label: "Align horizontal centers" },
  { mode: "right" as const, label: "Align right" },
  { mode: "top" as const, label: "Align top" },
  { mode: "middle" as const, label: "Align vertical centers" },
  { mode: "bottom" as const, label: "Align bottom" },
  { mode: "distribute-x" as const, label: "Distribute horizontally" },
  { mode: "distribute-y" as const, label: "Distribute vertically" },
];

const HANDLES: BoardResizeHandle[] = ["nw", "ne", "se", "sw"];
const ANCHORS = ["n", "e", "s", "w"] as const;

export const ALIGN_OPTIONS = [
  {
    value: "left" as const,
    label: "Align left",
    icon: (
      <Icon>
        <path d="M2.5 4h13M2.5 7.3h8M2.5 10.6h13M2.5 13.9h8" />
      </Icon>
    ),
  },
  {
    value: "center" as const,
    label: "Align center",
    icon: (
      <Icon>
        <path d="M2.5 4h13M5 7.3h8M2.5 10.6h13M5 13.9h8" />
      </Icon>
    ),
  },
  {
    value: "right" as const,
    label: "Align right",
    icon: (
      <Icon>
        <path d="M2.5 4h13M7.5 7.3h8M2.5 10.6h13M7.5 13.9h8" />
      </Icon>
    ),
  },
];

function ColorChoices({
  ids,
  activeColor,
  onPick,
}: {
  ids: readonly (ColorId | TextColorId)[];
  activeColor: ColorId | TextColorId | null;
  onPick: (color: ColorId | TextColorId) => void;
}) {
  return (
    <div className="board-color-row">
      {ids.map(color => {
        const textColor = isTextColor(color);
        const label = textColor
          ? TEXT_COLORS[color].label
          : COLORS[color].label;
        const background = textColor
          ? TEXT_COLORS[color].ink
          : COLORS[color].fill;
        const border =
          !textColor && isShapeColor(color) ? COLORS[color].border : undefined;
        return (
          <button
            key={color}
            type="button"
            className="board-color-choice"
            role="menuitemradio"
            aria-checked={activeColor === color}
            aria-label={`Set color ${label}`}
            title={label}
            onMouseDown={event => {
              event.preventDefault();
              onPick(color);
            }}
          >
            <span
              className="board-color-dot"
              style={{ background, borderColor: border }}
            />
          </button>
        );
      })}
    </div>
  );
}

const formatTextCommand = (
  command:
    | "bold"
    | "italic"
    | "underline"
    | "insertUnorderedList"
    | "insertOrderedList",
) => {
  document.execCommand("styleWithCSS", false, "false");
  document.execCommand(command);
};

const selectedAnchor = () => {
  const selection = window.getSelection();
  const node = selection?.anchorNode;
  if (!node) return null;
  const element =
    node.nodeType === Node.TEXT_NODE
      ? node.parentElement
      : (node as HTMLElement);
  return element?.closest("a") ?? null;
};

export function SelectionView({
  state,
  api,
}: {
  state: BoardState;
  api: BoardApi;
}) {
  const [inCode, setInCode] = React.useState(false);
  const [codeLanguage, setCodeLanguage] = React.useState("auto");
  const [activeMenu, setActiveMenu] = React.useState<ToolbarMenu>(null);
  const codeMenu = activeMenu === "code";
  const fontMenu = activeMenu === "font";
  const alignMenu = activeMenu === "align";
  const arrangeMenu = activeMenu === "arrange";
  const colorMenu = activeMenu === "color";
  const linkOpen = activeMenu === "link";
  const [linkValue, setLinkValue] = React.useState("https://");
  const [linkError, setLinkError] = React.useState("");
  const linkRange = React.useRef<Range | null>(null);
  const toolbarRef = React.useRef<HTMLDivElement>(null);
  const arrangeRef = React.useRef<HTMLDivElement>(null);
  const colorMenuRef = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar) return;
    const clamp = () => {
      toolbar.style.left = "50%";
      toolbar.style.width = "";
      const margin = 8;
      const width = document.documentElement.clientWidth;
      const available = width - margin * 2;
      let rect = toolbar.getBoundingClientRect();
      if (rect.width > available) {
        toolbar.style.width = `${available}px`;
        rect = toolbar.getBoundingClientRect();
      }
      const overflowRight = rect.right - (width - margin);
      const overflowLeft = margin - rect.left;
      const shift =
        overflowRight > 0
          ? overflowRight
          : overflowLeft > 0
            ? -overflowLeft
            : 0;
      if (!shift) return;
      const zoom = state.viewport.zoom || 1;

      toolbar.style.left = `calc(50% + ${-shift / zoom}px)`;
    };
    clamp();
    window.addEventListener("resize", clamp);
    return () => window.removeEventListener("resize", clamp);
  });

  React.useLayoutEffect(() => {
    if (!colorMenu) return;
    const menu = colorMenuRef.current;
    if (!menu) return;
    const clamp = () => {
      menu.style.transform = "";
      menu.style.maxHeight = "";
      const margin = 8;
      const width = document.documentElement.clientWidth;
      const height = document.documentElement.clientHeight;
      const rect = menu.getBoundingClientRect();
      const overflowRight = rect.right - (width - margin);
      const overflowLeft = margin - rect.left;
      const shift =
        overflowRight > 0
          ? -overflowRight
          : overflowLeft > 0
            ? overflowLeft
            : 0;
      if (shift) menu.style.transform = `translateX(${shift}px)`;
      const available = height - margin - rect.top;
      if (rect.height > available) {
        menu.style.maxHeight = `${Math.max(160, available)}px`;
      }
    };
    clamp();
    window.addEventListener("resize", clamp);
    return () => window.removeEventListener("resize", clamp);
  }, [colorMenu]);

  React.useEffect(() => {
    const update = () => {
      if (!state.editing) {
        setInCode(false);
        setActiveMenu(null);
        return;
      }
      const code = currentCodeElement();
      if (!code) {
        setInCode(false);
        setActiveMenu(null);
        return;
      }
      setInCode(true);
      setCodeLanguage(languageFromClass(code.className) ?? "auto");
    };
    document.addEventListener("selectionchange", update);
    update();
    return () => document.removeEventListener("selectionchange", update);
  }, [state.editing]);

  React.useEffect(() => {
    if (!arrangeMenu) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!arrangeRef.current?.contains(event.target as Node)) {
        setActiveMenu(null);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, true);
  }, [arrangeMenu]);

  const selected = state.selected
    .map(id => state.doc.objects[id])
    .filter(Boolean);
  if (!selected.length || selected.every(object => object?.locked)) return null;
  const colorPalette = colorPaletteForObjects(selected.filter(Boolean));
  const colorValues = selected.map(object =>
    object?.kind === "text"
      ? (object.textColor ?? null)
      : (object?.color ?? null),
  );
  const firstColor = colorValues[0] ?? null;
  const activeColor =
    firstColor && colorValues.every(value => value === firstColor)
      ? firstColor
      : null;
  const colorMixed =
    !activeColor && colorValues.some(value => value !== colorValues[0]);
  const activeColorSpec = activeColor
    ? colorPalette === "text"
      ? {
          fill: TEXT_COLORS[activeColor as TextColorId].ink,
          border: undefined,
        }
      : COLORS[activeColor as ColorId]
    : null;
  const colorLabel =
    colorPalette === "text"
      ? "Text color"
      : colorPalette === "sticker"
        ? "Sticker color"
        : "Fill color";
  const firstAlign = selected[0] ? alignOf(selected[0]) : null;
  const activeAlign =
    firstAlign && selected.every(object => alignOf(object) === firstAlign)
      ? firstAlign
      : null;
  const activeAlignOption =
    ALIGN_OPTIONS.find(option => option.value === activeAlign) ??
    ALIGN_OPTIONS[0];
  const editingObject = state.editing ? state.doc.objects[state.editing] : null;
  const hasObjectStyle = selected.some(
    object => object && object.kind !== "image",
  );
  const sizeable = selected.every(
    object => object && canChangeFontSize(object),
  );
  const firstFont = selected[0] ? fontSizeOf(selected[0]) : null;
  const activeFont =
    sizeable &&
    firstFont &&
    selected.every(object => object && fontSizeOf(object) === firstFont)
      ? firstFont
      : null;
  const applyFontSize = (size: FontSize) => {
    api.setFontSize(size);
    setActiveMenu(null);
  };

  const openLink = () => {
    if (linkOpen) {
      setActiveMenu(null);
      return;
    }
    const anchor = selectedAnchor();
    const selection = window.getSelection();
    if (!selection) return;
    if (anchor) {
      const range = document.createRange();
      range.selectNodeContents(anchor);
      selection.removeAllRanges();
      selection.addRange(range);
      document.execCommand("unlink");
      return;
    }
    if (!selection.rangeCount || selection.isCollapsed) return;
    linkRange.current = selection.getRangeAt(0).cloneRange();
    setLinkValue("https://");
    setLinkError("");
    setActiveMenu("link");
  };

  const applyLink = () => {
    const url = normalizeLinkUrl(linkValue);
    if (!url) {
      setLinkError("Enter a valid web or email link.");
      return;
    }
    const range = linkRange.current;
    const selection = window.getSelection();
    if (!range || !selection) {
      setLinkError("Select text to link.");
      return;
    }
    const editor = range.startContainer.parentElement?.closest<HTMLElement>(
      "[contenteditable='true']",
    );
    editor?.focus();
    selection.removeAllRanges();
    selection.addRange(range);
    document.execCommand("createLink", false, url);
    setActiveMenu(null);
    setLinkError("");
  };

  const cancelLink = () => {
    setActiveMenu(null);
    setLinkError("");
    const range = linkRange.current;
    const editor = range?.startContainer.parentElement?.closest<HTMLElement>(
      "[contenteditable='true']",
    );
    editor?.focus();
  };

  const insertCode = () => {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) return;
    const range = selection.getRangeAt(0);
    const text = selection.toString();
    range.deleteContents();
    const pre = document.createElement("pre");
    const code = document.createElement("code");
    code.className = "language-auto";
    code.textContent = text;
    pre.appendChild(code);
    const after = document.createElement("p");
    after.appendChild(document.createElement("br"));
    const fragment = document.createDocumentFragment();
    fragment.append(pre, after);
    range.insertNode(fragment);
    const caret = document.createRange();
    caret.selectNodeContents(code);
    caret.collapse(false);
    selection.removeAllRanges();
    selection.addRange(caret);
    const editor = code.closest(".board-editor");
    if (state.editing) api.setCodeBlockMode(state.editing);
    if (editor) editor.dispatchEvent(new Event("input", { bubbles: true }));
  };

  const applyCodeLanguage = (language: string) => {
    const code = currentCodeElement();
    if (!code) return;
    code.className = `language-${language}`;
    const editor = code.closest(".board-editor");
    if (editor) editor.dispatchEvent(new Event("input", { bubbles: true }));
    setCodeLanguage(language);
    setActiveMenu(null);
  };

  return (
    <BoardSelection className="board-selection">
      {HANDLES.map(handle => (
        <button
          key={handle}
          type="button"
          className={`board-handle board-handle--${handle}`}
          data-handle={handle}
          aria-label={`Resize ${handle}`}
          tabIndex={-1}
          onPointerDown={event => {
            event.preventDefault();
            event.stopPropagation();
            api.resizeSelect(handle, event.nativeEvent);
          }}
        />
      ))}
      {state.selected.length === 1 && !state.editing
        ? ANCHORS.map(side => (
            <button
              key={side}
              type="button"
              className={`board-anchor board-anchor--${side}`}
              aria-label={`Connect from ${side}`}
              title="Drag to connect"
              tabIndex={-1}
              onPointerDown={event => {
                event.preventDefault();
                event.stopPropagation();
                api.startConnect(side, event.nativeEvent);
              }}
            />
          ))
        : null}
      <div
        ref={toolbarRef}
        className="board-sel-toolbar"
        onPointerDown={event => event.stopPropagation()}
      >
        {editingObject ? (
          <>
            {(
              [
                ["bold", "B", "Bold"],
                ["italic", "I", "Italic"],
                ["underline", "U", "Underline"],
              ] as const
            ).map(([command, label, title]) => (
              <button
                key={command}
                type="button"
                className="board-format-btn"
                aria-label={title}
                title={title}
                style={{
                  fontWeight: command === "bold" ? 700 : 400,
                  fontStyle: command === "italic" ? "italic" : "normal",
                  textDecoration:
                    command === "underline" ? "underline" : "none",
                }}
                onMouseDown={event => {
                  event.preventDefault();
                  formatTextCommand(command);
                }}
                onKeyDown={event => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    formatTextCommand(command);
                  }
                }}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              className="board-format-btn"
              aria-label="Bulleted list"
              title="Bulleted list"
              onMouseDown={event => {
                event.preventDefault();
                formatTextCommand("insertUnorderedList");
              }}
            >
              •
            </button>
            <button
              type="button"
              className="board-format-btn board-format-numbered"
              aria-label="Numbered list"
              title="Numbered list"
              onMouseDown={event => {
                event.preventDefault();
                formatTextCommand("insertOrderedList");
              }}
            >
              1.
            </button>
            <span className="board-sel-divider" />
            <div className="board-link-group">
              <button
                type="button"
                className="board-format-btn"
                aria-label="Add or remove link"
                aria-haspopup="dialog"
                aria-expanded={linkOpen}
                title="Link"
                onMouseDown={event => {
                  event.preventDefault();
                  openLink();
                }}
              >
                {LinkIcon}
              </button>
              {linkOpen ? (
                <form
                  className="board-link-popover"
                  aria-label="Link URL"
                  onSubmit={event => {
                    event.preventDefault();
                    applyLink();
                  }}
                  onMouseDown={event => event.stopPropagation()}
                >
                  <input
                    autoFocus
                    value={linkValue}
                    aria-label="Link URL"
                    placeholder="https://example.com"
                    onChange={event => {
                      setLinkValue(event.target.value);
                      setLinkError("");
                    }}
                    onKeyDown={event => {
                      if (event.key === "Escape") {
                        event.preventDefault();
                        cancelLink();
                      }
                    }}
                  />
                  <button type="submit">Apply</button>
                  <button
                    type="button"
                    aria-label="Cancel link"
                    onClick={cancelLink}
                  >
                    ×
                  </button>
                  {linkError ? (
                    <span className="board-link-error" role="alert">
                      {linkError}
                    </span>
                  ) : null}
                </form>
              ) : null}
            </div>
            <button
              type="button"
              className="board-format-btn"
              aria-label="Insert code block"
              title="Code block"
              onMouseDown={event => {
                event.preventDefault();
                insertCode();
              }}
            >
              {CodeIcon}
            </button>
            {inCode ? (
              <button
                type="button"
                className="board-code-lang"
                aria-label="Code language"
                aria-haspopup="menu"
                aria-expanded={codeMenu}
                onMouseDown={event => {
                  event.preventDefault();
                  setActiveMenu(menu => toggleToolbarMenu(menu, "code"));
                }}
              >
                {CODE_LANGUAGES.find(
                  language => language.value === codeLanguage,
                )?.label ?? "Auto"}
                <span aria-hidden="true">▾</span>
              </button>
            ) : null}
            <span className="board-sel-divider" />
          </>
        ) : null}
        {hasObjectStyle ? (
          <div className="board-menu-group">
            <button
              type="button"
              className="board-menu-trigger board-align-trigger"
              aria-label="Text alignment"
              aria-haspopup="menu"
              aria-expanded={alignMenu}
              title={activeAlignOption.label}
              data-mixed={activeAlign ? undefined : ""}
              onMouseDown={event => {
                event.preventDefault();
                setActiveMenu(menu => toggleToolbarMenu(menu, "align"));
              }}
            >
              {activeAlignOption.icon}
              <span className="board-menu-caret" aria-hidden="true">
                ▾
              </span>
            </button>
            {alignMenu ? (
              <div
                className="board-popover board-align-menu"
                role="menu"
                aria-label="Text alignment"
                onMouseDown={event => event.stopPropagation()}
              >
                {ALIGN_OPTIONS.map(option => (
                  <button
                    key={option.value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={activeAlign === option.value}
                    onMouseDown={event => {
                      event.preventDefault();
                      api.setAlign(option.value);
                      setActiveMenu(null);
                    }}
                  >
                    {option.icon}
                    <span>{option.label.replace("Align ", "")}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        {state.selected.length > 1 ? (
          <div
            ref={arrangeRef}
            className="board-menu-group board-arrange-group"
          >
            <button
              type="button"
              className="board-menu-trigger board-arrange-trigger"
              aria-label="Arrange selection"
              aria-haspopup="menu"
              aria-expanded={arrangeMenu}
              title="Arrange"
              onMouseDown={event => {
                event.preventDefault();
                setActiveMenu(menu => toggleToolbarMenu(menu, "arrange"));
              }}
            >
              Arrange
              <span className="board-menu-caret" aria-hidden="true">
                ▾
              </span>
            </button>
            {arrangeMenu ? (
              <div
                className="board-popover board-align-menu board-arrange-menu"
                role="menu"
                aria-label="Arrange selection"
                onMouseDown={event => event.stopPropagation()}
              >
                {ARRANGE_OPTIONS.map(option => (
                  <button
                    key={option.mode}
                    type="button"
                    role="menuitem"
                    onMouseDown={event => {
                      event.preventDefault();
                      api.arrangeSelection(option.mode);
                      setActiveMenu(null);
                    }}
                  >
                    <span>{option.label}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        {sizeable ? (
          <div className="board-font-group">
            <button
              type="button"
              className="board-font-size"
              aria-label="Font size"
              aria-haspopup="menu"
              aria-expanded={fontMenu}
              title="Font size"
              onMouseDown={event => {
                event.preventDefault();
                setActiveMenu(menu => toggleToolbarMenu(menu, "font"));
              }}
            >
              {activeFont ? FONT_SIZES[activeFont].label : "Mixed"}
              <span aria-hidden="true">▾</span>
            </button>
            {fontMenu ? (
              <div
                className="board-font-menu"
                role="menu"
                aria-label="Font size"
                onMouseDown={event => event.stopPropagation()}
              >
                {FONT_SIZE_OPTIONS.map(size => (
                  <button
                    key={size}
                    type="button"
                    role="menuitemradio"
                    aria-checked={activeFont === size}
                    onMouseDown={event => {
                      event.preventDefault();
                      applyFontSize(size);
                    }}
                  >
                    <span
                      className="board-font-menu-label"
                      style={{ fontSize: FONT_SIZES[size].px }}
                    >
                      {FONT_SIZES[size].label}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        {colorPalette ? <span className="board-sel-divider" /> : null}
        {colorPalette ? (
          <div className="board-menu-group">
            <button
              type="button"
              className="board-menu-trigger board-color-trigger"
              aria-label={colorLabel}
              aria-haspopup="menu"
              aria-expanded={colorMenu}
              title={colorLabel}
              data-mixed={colorMixed ? "" : undefined}
              onMouseDown={event => {
                event.preventDefault();
                setActiveMenu(menu => toggleToolbarMenu(menu, "color"));
              }}
            >
              <span
                className="board-color-dot"
                style={
                  activeColorSpec
                    ? {
                        background: activeColorSpec.fill,
                        borderColor: activeColorSpec.border,
                      }
                    : undefined
                }
              />
              <span className="board-menu-caret" aria-hidden="true">
                ▾
              </span>
            </button>
            {colorMenu ? (
              <div
                ref={colorMenuRef}
                className="board-popover board-color-menu"
                role="menu"
                aria-label={colorLabel}
                onMouseDown={event => event.stopPropagation()}
              >
                {colorPalette === "shape" ? (
                  <>
                    <ColorChoices
                      ids={SHAPE_SOLID_COLOR_IDS}
                      activeColor={activeColor}
                      onPick={color => {
                        api.setColor(color);
                        setActiveMenu(null);
                      }}
                    />
                    <ColorChoices
                      ids={SHAPE_TINT_COLOR_IDS}
                      activeColor={activeColor}
                      onPick={color => {
                        api.setColor(color);
                        setActiveMenu(null);
                      }}
                    />
                  </>
                ) : (
                  <ColorChoices
                    ids={
                      colorPalette === "text"
                        ? TEXT_COLOR_IDS
                        : STICKER_COLOR_IDS
                    }
                    activeColor={activeColor}
                    onPick={color => {
                      api.setColor(color);
                      setActiveMenu(null);
                    }}
                  />
                )}
              </div>
            ) : null}
          </div>
        ) : null}
        {colorPalette ? <span className="board-sel-divider" /> : null}
        <button
          type="button"
          className="board-sel-action"
          aria-label="Duplicate selection"
          title="Duplicate (⌘D)"
          onClick={() => api.duplicateSelection()}
        >
          {DuplicateIcon}
        </button>
        <button
          type="button"
          className="board-sel-action board-sel-action--danger"
          aria-label="Delete selection"
          title="Delete"
          onClick={() => api.removeSelected()}
        >
          {TrashIcon}
        </button>
        {codeMenu && inCode ? (
          <div
            className="board-code-menu"
            role="menu"
            aria-label="Code language"
            onMouseDown={event => event.stopPropagation()}
          >
            {CODE_LANGUAGES.map(language => (
              <button
                key={language.value}
                type="button"
                role="menuitemradio"
                aria-checked={codeLanguage === language.value}
                onMouseDown={event => {
                  event.preventDefault();
                  applyCodeLanguage(language.value);
                }}
              >
                {language.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </BoardSelection>
  );
}
