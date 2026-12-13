export async function publishedDentalTitles(): Promise<string[]> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!base || !key) throw Error('기존 게시글 제목 조회 설정을 확인하세요.');
  const titles: string[] = [];
  for (let offset = 0; ; offset += 500) {
    const params = new URLSearchParams({select:'title',category:'eq.디지털스마일치과',order:'created_at.desc,id.desc',limit:'500',offset:String(offset)});
    const response = await fetch(base + '/rest/v1/blog_articles?' + params, {headers:{apikey:key, Authorization:'Bearer '+key},cache:'no-store'});
    if (!response.ok) throw Error('기존 게시글의 제목을 확인할 수 없습니다.');
    const rows: {title:string}[] = await response.json();
    titles.push(...rows.map(row => row.title));
    if (rows.length < 500) return titles;
  }
}
export function titleKey(value:string) {
  return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
}
export function similarDentalTitle(first:string, second:string) {
  const a=titleKey(first), b=titleKey(second);
  if (a===b) return true;
  const grams=(s:string)=>new Set(Array.from({length:Math.max(0,s.length-2)},(_,i)=>s.slice(i,i+3)));
  const x=grams(a), y=grams(b);
  const common=[...x].filter(term=>y.has(term)).length;
  return common >= 6 && 2*common/(x.size+y.size) >= 0.78;
}
