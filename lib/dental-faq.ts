export const faqHeading = /^(?:#{1,4}\s+|\*\*)(?=[^\n]*(?:\bFAQ\b|Q\s*&\s*A|자주\s*(?:묻는|하는|받는)\s*질문|흔한 질문|常见问|常見問|よくある質|Frequently Asked Questions))[^\n]+/im;

export function hasDentalFaq(content: string) {
  return Array.from(content.matchAll(new RegExp(faqHeading.source, "gim"))).some(match => {

  const body = content.slice(match.index + match[0].length).split(/\n#{1,2}\s+(?![^\n]*[?？])/)[0];
  return /(?:^|\n)[^\n]*[?？][^\n]*\n\s*[^\s#][^\n]{5,}/m.test(body)
    || /(?:^|\n)\s*[*]*(?:A\d*\s*[.:：]|답변\s*[:：]|答\s*[:：])[^\n]{6,}/im.test(body);
  });
}

export function dentalFaqError(category: string, content: string) {
  return /디지털스[마미]일치과/.test(category.replace(/\s/g,'')) && !hasDentalFaq(content)
    ? '제목이나 주제와 연결되는 FAQ 질문과 답변을 본문에 포함해 주세요.' : '';
}
