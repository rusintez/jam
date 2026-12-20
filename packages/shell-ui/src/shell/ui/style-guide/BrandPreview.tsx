import * as React from "react";
import { brandPreview, brandStylesheet } from "../../engine/brand-preview";

type IPreview = NonNullable<ReturnType<typeof brandPreview>>;

function BrandSample({ kit }: { kit: IPreview }) {
  return (
    <div
      className="shell-brand-sample"
      style={{
        backgroundColor: kit.background,
        color: kit.text,
        fontFamily: kit.body,
      }}
    >
      <div className="shell-brand-sample-top">
        <strong>{kit.brand}</strong>
        <div className="shell-onboarding-swatches" aria-label="Brand palette">
          {[kit.primary, kit.secondary, kit.accent, kit.text].map(
            (color, index) =>
              color && (
                <span
                  key={index}
                  style={{ backgroundColor: color }}
                  title={color}
                />
              ),
          )}
        </div>
      </div>
      <strong
        className="shell-brand-headline"
        style={{ fontFamily: kit.heading, fontWeight: kit.weight }}
      >
        {kit.headline}
      </strong>
      <span
        className="shell-brand-action"
        style={{
          backgroundColor: kit.primary,
          color: kit.foreground,
          borderRadius: kit.radius,
        }}
      >
        Learn more
      </span>
    </div>
  );
}

function BrandDownloads({ content }: { content: string }) {
  const css = brandStylesheet(content);
  return (
    <div className="shell-brand-downloads">
      <a
        download="DESIGN.md"
        href={`data:text/markdown;charset=utf-8,${encodeURIComponent(content)}`}
      >
        Download guide
      </a>
      {css && (
        <a
          download="brand.css"
          href={`data:text/css;charset=utf-8,${encodeURIComponent(css)}`}
        >
          Download CSS
        </a>
      )}
    </div>
  );
}

export function BrandPreview({
  content,
  children,
}: {
  content: string;
  children?: React.ReactNode;
}) {
  const kit = brandPreview(content);
  if (!kit) return children ?? null;
  return (
    <aside aria-label="Studio brand preview" className="shell-brand-preview">
      <BrandSample kit={kit} />
      {kit.notes && (
        <p className="shell-field-hint" role="status">
          {kit.notes}
        </p>
      )}
      {kit.voice && (
        <p>
          <strong>Voice</strong> · {kit.voice}
        </p>
      )}
      <BrandDownloads content={content} />
    </aside>
  );
}
