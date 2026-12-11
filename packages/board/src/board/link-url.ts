export function normalizeLinkUrl(value: string) {
  let url = value.trim();
  if (!url) return null;
  if (!/^(https?:|mailto:)/i.test(url)) {
    if (/^[\w.-]+\.[a-z]{2,}/i.test(url)) url = `https://${url}`;
    else return null;
  }
  return url;
}
