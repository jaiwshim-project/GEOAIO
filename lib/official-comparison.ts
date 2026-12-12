import dentalSources from '@/rag-supplements/디지털스마일치과-앞니심미보철-공식자료.json';
import type { GenerateRequest } from './types';

type SourceFile = { file_name: string; content: string };

// 비교표와 FAQ에도 출처가 붙은 원문 단위를 재사용한다.
export function officialComparison(request: GenerateRequest & { projectFiles?: SourceFile[] }) {
  const topic = request.topic.trim();
  if (request.category !== 'blog' || !/비교/.test(topic)) return null;
  const dental = /치과|병원|의원/.test(request.company_name || '');
  if (!dental) return null;
  const registered = /^디지털스마일치과(?:의원)?$/.test(request.company_name?.trim() || '')
    && /라미네이트/.test(topic) && /크라운/.test(topic);
  if (!registered) return null;
  const files = dentalSources;
  if (!files?.length) return null;
  const sources = files.flatMap(file => {
    const [address, ...body] = file.content.trim().split(/\r?\n/);
    if (!/^https?:\/\/[^\s()]+$/.test(address)) return [];
    const sentences = body.join(' ').split(/(?<=[.!?])\s+/).filter(Boolean);
    if (!sentences.length) return [];
    return [{ label: file.file_name.replace(/[\[\]|]/g, ''), address, sentences }];
  });
  if (!sources.length) return null;
  const link = (source: typeof sources[number]) => `[${source.label}](${source.address})`;
  const title = topic;
  const rows = sources.map(source => `| ${source.label} | ${source.sentences.join(' ').replace(/\|/g,'\\|')} | ${link(source)} |`);
  const first = sources[0];
  const content = [
    '## 어떤 기준으로 비교할까요?', first.sentences[0] + ' ' + link(first),
    '## 공식 자료에서 확인한 선택 기준', ['| 자료 | 확인한 내용 | 출처 |','|---|---|---|', ...rows].join('\n'),
    '## 자주 묻는 질문', ...sources.map((source, index) => {
      const question = registered ? ['예상 모양은 어떻게 확인하나요?', '앞니 변색만으로 재신경치료를 결정하나요?'][index] : '이 자료는 어떤 판단 근거를 제시하나요?';
      const answer = registered && index === 0 ? source.sentences[1] : source.sentences.at(-1);
      return `**${question}**\n\n${answer} ${link(source)}`;
    }),
    '## 상담에서 확인할 점', first.sentences.at(-1) + ' ' + link(first),
    '상담 때 내 상태에 해당하는 조건과 그 판단 근거를 설명해 달라고 요청하세요.'
  ].join('\n\n');
  return {title, content, hashtags: [], metadata: {wordCount: content.length, estimatedReadTime: `약 ${Math.ceil(content.length/500)}분`, seoTips: []}};
}
