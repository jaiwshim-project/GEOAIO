/** Keep generated citations readable in both new and previously published articles. */
export function compactArticleSources(markdown: string): string {
  let hasOriginal = false;
  const seen = new Set<string>();
  return markdown.replace(/\[[^\]\n]+\]\(https?:\/\/[^)\n]+\)(?:[ \t]*·[ \t]*\[[^\]\n]+\]\(https?:\/\/[^)\n]+\))*/g, group => {
    const kept = [];
    for (const match of group.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)) {
      const [, label, url] = match;
      if (/^(?:공식 블로그 원문|출처 원문\s*보기)$/.test(label)) {
        if (hasOriginal) continue;
        hasOriginal = true;
      } else if (/^(?:병원 공식 진료 안내$|관련 (?:진료 안내|공식 증례) · )/.test(label)) {
        if (seen.has(url)) continue;
        seen.add(url);
      }
      kept.push(match[0]);
    }
    return kept.join(' · ');
  });
}
