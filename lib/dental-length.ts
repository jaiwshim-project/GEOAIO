export function dentalRange(tone: string, topic = ''): [number, number] {
  if (/심층|심화|종합 가이드/.test(topic + tone)) return [3500, 4500];
  if (/간결|체크|오해|단일 질문/.test(tone)) return [1200, 2000];
  if (/비교|사례/.test(tone)) return [2500, 3500];
  return [2000, 3000];
}

export function dentalBodyLength(content: string) {
  return Array.from(content.replace(/\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/<[^>]+>|https?:\/\/\S+|[\s#*|`_>-]/g, '')).length;
}

export function dentalLengthError(category: string, tone: string, title: string, content: string) {
  if (!/디지털스[마미]일치과/.test(category.replace(/\s/g, ''))) return '';
  const count = dentalBodyLength(content);
  const [minimum] = dentalRange(tone, title);
  return count < minimum ? `본문은 공백 제외 최소 ${minimum}자입니다. 현재 ${count}자입니다.` : '';
}
