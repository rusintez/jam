import { manifest, type SkillSource } from "agents/skills";
import type { ISkill } from "../contracts";

const name = "studio-artifacts";
const description =
  "Create or revise a website, landing page, slide deck, presentation, document, design, dashboard, prototype or other HTML deliverable and show its live preview in Studio. Skip explanations, reviews and outline-only requests.";

const body = `# Studio artifacts

Use HTML for a requested visual deliverable that can run in a browser, including slide decks. Respect any explicit output format, download-only request or instruction to avoid publishing.

1. Apply the active project or company style guide from context (brand colors, typography, spacing, and component library) to every artifact. If no guide applies, still establish a cohesive professional visual system.
2. Use the linked sandbox. For a new artifact choose a dedicated directory under /workspace and a distinct title. Check existing files first. Keep unrelated projects, source files and secrets out of the preview directory.
3. Build a complete static entry page and include its local assets using relative URLs. Verify the result before publishing. For a deck, check that slides fit and navigation works.
4. Call publish_artifact with title, path (the output directory), entry (relative to path, default index.html), and kind. Choose kind: site for websites, landing pages and web apps; deck for slide decks and presentations; doc for documents, briefs, reports and specs; design for visual designs, mockups and prototypes; board for mood boards; other when none fit. For example, a deck at /workspace/deck/slides.html uses path "deck", entry "slides.html", and kind "deck". For revisions pass the original artifactId. Studio opens the published result automatically.
5. Include a short [Live preview](URL) link using the exact URL returned by the tool. The published artifact card includes a download button for its entry file; do not call attach_file separately for that entry page. If publication fails, fix the error or explain the blocker. Never invent a URL.

A Studio preview needs no exposed server. Only use expose_port for a separate request for public hosting of a running service.`;

export const studioSkillSource = (): SkillSource =>
  manifest({
    id: "shell:studio",
    skills: [
      {
        name,
        description,
        body,
        resources: [],
        metadata: { source: "Breezy" },
      },
    ],
  });

export const studioLibrarySkill = (workspaceId: string): ISkill => ({
  id: "builtin:shell:studio-artifacts",
  workspaceId,
  name,
  description,
  instructions: body,
  createdAt: 0,
  builtIn: true,
  source: "Breezy",
  resourceCount: 0,
});

export const isStudioSkillName = (input: string) =>
  input.trim().toLowerCase() === name;
