const ICON_PART = /^[a-z0-9-]+$/i;

export function iconifyIconUrl(prefix: string, name: string, color?: string) {
  if (
    !ICON_PART.test(prefix) ||
    !ICON_PART.test(name) ||
    prefix.length > 60 ||
    name.length > 100
  ) {
    return null;
  }
  const tint =
    color && /^#[0-9a-f]{6}$/i.test(color)
      ? `?color=${encodeURIComponent(color)}`
      : "";
  return `https://api.iconify.design/${prefix}/${name}.svg${tint}`;
}
