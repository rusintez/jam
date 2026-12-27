import * as React from "react";
import { Building2Icon } from "lucide-react";

function AccountLogo({ imageUrl }: { imageUrl?: string | null }) {
  if (imageUrl) {
    return (
      <img
        className="size-full object-cover"
        src={imageUrl}
        alt=""
        aria-hidden="true"
      />
    );
  }
  return <Building2Icon aria-hidden="true" />;
}

export function AccountLogoBox({
  imageUrl,
  size = "lg",
}: {
  imageUrl?: string | null;
  size?: "lg" | "sm";
}) {
  const box =
    size === "lg"
      ? imageUrl
        ? "aspect-square size-8 rounded-lg border border-sidebar-border"
        : "aspect-square size-8 rounded-lg bg-sidebar-primary text-sidebar-primary-foreground"
      : "size-6 rounded-md border";
  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden ${box} [&_svg]:size-4`}
    >
      <AccountLogo imageUrl={imageUrl} />
    </div>
  );
}
