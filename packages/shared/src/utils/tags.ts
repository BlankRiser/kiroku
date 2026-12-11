export function buildTagKeys(tagIds: readonly string[]): string {
  const unique = [...new Set(tagIds.filter(Boolean))];
  if (unique.length === 0) {
    return "";
  }
  return `,${unique.join(",")},`;
}

export function buildMemoSearchText(
  content: string,
  tagNames: readonly string[] = [],
  linkText: readonly string[] = []
): string {
  return [content, ...tagNames, ...linkText]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}
