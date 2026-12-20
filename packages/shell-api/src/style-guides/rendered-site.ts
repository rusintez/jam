import type { HTTPRequest } from "@cloudflare/puppeteer";
import { normalizeSiteUrl } from "./site-capture";
import { sanitizeLine } from "./html";

const viewport = { width: 1440, height: 960 };

// Serialized into an isolated browser session. Keep this function self-contained.
export const samplePage = () => {
  const elements = [
    "body",
    "html",
    "main",
    "h1",
    "main p, article p",
    "main button, main a, main [role=button]",
    "header a, header button, [role=button], button",
  ].map(selector =>
    Array.from(document.querySelectorAll<HTMLElement>(selector))
      .slice(0, 48)
      .filter(
        node =>
          node.checkVisibility({
            checkOpacity: true,
            checkVisibilityCSS: true,
          }) && node.offsetWidth > 0,
      )
      .map(node => {
        const style = getComputedStyle(node);
        return {
          background: style.backgroundColor,
          color: style.color,
          font: style.fontFamily.slice(0, 160),
          size: style.fontSize,
          weight: style.fontWeight,
          radius: style.borderTopLeftRadius,
          padding: style.paddingInlineStart,
          text: node.innerText.slice(0, 180),
        };
      }),
  );
  const images = Array.from(document.images)
    .filter(image => image.offsetWidth > 0)
    .slice(0, 32);
  const logo = images.find(
    image =>
      image.closest("header, nav") &&
      /logo|wordmark/i.test(image.alt + image.className + image.src),
  );
  return {
    elements,
    logo: logo?.currentSrc.slice(0, 1024),
    alt: images
      .filter(image => image.closest("main") && image.alt)
      .slice(0, 3)
      .map(image => image.alt.slice(0, 100)),
  };
};

type IElement = ReturnType<typeof samplePage>["elements"][number][number];

export type IRenderedSite = {
  background: string;
  color: string;
  action?: IElement;
  heading?: IElement;
  body: IElement;
  logo?: string;
  imagery: string[];
  viewport: string;
};

const opaque = (node: IElement) =>
  !/^(transparent|rgba\(.*?, 0\))$/.test(node.background);

export const summarizePage = (
  page: ReturnType<typeof samplePage>,
): IRenderedSite | undefined => {
  const [body, root, main, headings, paragraphs, primary, actions] =
    page.elements;
  const base = paragraphs[0] ?? body[0];
  if (!base || !body[0]?.text.trim()) return;
  const canvas = [...main, ...body, ...root].find(opaque);
  const background = canvas?.background ?? "rgb(255, 255, 255)";
  const action = [...primary, ...actions].find(
    el => opaque(el) && el.background !== background && el.text.trim(),
  );
  return {
    background,
    color: base.color,
    body: base,
    action,
    heading: headings[0],
    logo: page.logo,
    imagery: page.alt.map(text => sanitizeLine(text, 100)),
    viewport: `${viewport.width} × ${viewport.height}`,
  };
};

const allowRequest = (request: HTTPRequest) => {
  if (request.method() !== "GET" || request.redirectChain().length > 3)
    return false;
  if (
    ![
      "document",
      "script",
      "stylesheet",
      "font",
      "image",
      "xhr",
      "fetch",
    ].includes(request.resourceType())
  )
    return false;
  try {
    normalizeSiteUrl(request.url());
    return true;
  } catch {
    return false;
  }
};

export const renderSite = async (binding: BrowserRun, input: string) => {
  const target = normalizeSiteUrl(input);
  const { launch } = await import("@cloudflare/puppeteer");
  const browser = await launch(binding);
  try {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    await page.setBypassServiceWorker(true);
    await page.setRequestInterception(true);
    page.on("request", request => {
      const result = allowRequest(request)
        ? request.continue()
        : request.abort();
      void result.catch(() => undefined);
    });
    const response = await page.goto(target.href, {
      waitUntil: "domcontentloaded",
      timeout: 8500,
    });
    if (!response?.ok()) return;
    await page
      .waitForNetworkIdle({ idleTime: 350, timeout: 1800 })
      .catch(() => undefined);
    if (normalizeSiteUrl(page.url()).origin !== target.origin) return;
    const realm = page.mainFrame().isolatedRealm();
    return summarizePage(await realm.evaluate(samplePage));
  } finally {
    await browser.close();
  }
};
