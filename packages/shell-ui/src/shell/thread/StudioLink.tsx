import * as React from "react";
import {
  useInRouterContext,
  useLinkClickHandler,
  useLocation,
} from "react-router-dom";
import {
  studioSearch,
  studioTargetFromUrl,
  type IStudioTarget,
} from "../engine/studio-preview";

export const OnStudioOpen = React.createContext<(() => void) | null>(null);

type ILinkProps = {
  href?: string;
  studioTarget?: IStudioTarget;
  children: React.ReactNode;
  className?: string;
  label?: string;
};

function RoutedStudioLink({
  studioTarget,
  href,
  children,
  className,
  label,
}: ILinkProps & { studioTarget: IStudioTarget }) {
  const { pathname, search } = useLocation();
  const onOpen = React.useContext(OnStudioOpen);
  const targetSearch = studioSearch(search, studioTarget);
  const onClick = useLinkClickHandler<HTMLAnchorElement>({
    pathname,
    search: targetSearch,
  });
  return (
    <a
      href={href ?? `${pathname}${targetSearch}`}
      className={className}
      title="Open in Studio"
      aria-label={label}
      onClick={event => {
        onClick(event);
        if (event.defaultPrevented) onOpen?.();
      }}
      rel="noreferrer"
    >
      {children}
    </a>
  );
}

export function StudioLink(props: ILinkProps) {
  const routed = useInRouterContext();
  const studioTarget =
    props.studioTarget ?? (props.href ? studioTargetFromUrl(props.href) : null);
  if (routed && studioTarget) {
    return <RoutedStudioLink {...props} studioTarget={studioTarget} />;
  }
  if (props.href) {
    return (
      <a
        href={props.href}
        className={props.className}
        target="_blank"
        rel="noreferrer"
      >
        {props.children}
      </a>
    );
  }
  return <span className={props.className}>{props.children}</span>;
}

const previewPattern =
  /\b(https:\/\/preview\.breezy\.zsx\.app\/p\/[^\s<>"'()`[\]]*[^\s<>"'()`[\].,;:!?])/gi;

export function PreviewText({ text }: { text: string }) {
  if (!text.includes("/p/")) return text;
  return text.split(previewPattern).map((part, index) =>
    index % 2 && studioTargetFromUrl(part) ? (
      <StudioLink key={index} href={part}>
        {part}
      </StudioLink>
    ) : (
      part
    ),
  );
}
