const origin = 'https://www.digitalsmiledc.com';
const plain = s => s.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|amp|quot|lt|gt);/g,x=>({'&nbsp;':' ','&amp;':'&','&quot;':'"','&lt;':'<','&gt;':'>'}[x])).replace(/\s+/g,' ').trim();
async function get(path) {
  const u=new URL(path,origin);
  if(u.origin!==origin) throw Error('source host');
  const res=await fetch(u,{headers:{'User-Agent':'Mozilla/5.0'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!res.ok) throw Error('source unavailable '+res.status);
  return res.text();
}
function links(html) {
  const found=new Map();
  for(const m of html.matchAll(/<a\b[^>]*?\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)){
    let u;try{u=new URL(m[1].replace(/&amp;/g,'&'),origin)}catch{continue}
    if(u.origin!==origin||u.hash)continue;
    let title=plain(m[2]).split(/공지사항|작성자|조회수| · /)[0].trim().slice(0,100);
    if(!title||title.length<2||found.has(u.href))continue;
    found.set(u.href,{title,url:u.href});
  }
  return [...found.values()];
}
export async function discover(){
  const list=links(await get('/blog/'));
  const pages=list.filter(x=>!x.url.includes('?')&&/\/(?:digital-|advanced-|natural-|full-|orthodont|tmj|root-|tooth-|esthetic|endodont)/.test(new URL(x.url).pathname));
  const menus=list.filter(x=>/\/blog-[\w-]+\/?$/.test(x.url));
  const boards=await Promise.allSettled(menus.map(x=>get(x.url)));
  const all=[...list,...boards.flatMap(x=>x.status==='fulfilled'?links(x.value):[])];
  return [...new Map([...pages,...all.filter(x=>x.url.includes('bmode=view')&&new URL(x.url).pathname.startsWith('/blog-'))].map(x=>[x.url,x])).values()];
}
export async function readSource(item){
  let html=await get(item.url);
  const article=item.url.includes('bmode=view');
  const match=article?html.match(/<[^>]+class=["'][^"']*board_txt_area[^"']*["'][^>]*>/i):html.match(/<[^>]+id=["']doz_body["'][^>]*>/i);
  if(!match)throw Error('missing body');
  html=html.slice(match.index+match[0].length).split(/<footer\b|id=["']doz_footer|class=["'][^"']*board_comment/i)[0];
  const body=plain(html).slice(0,9500);
  if(body.length<250)throw Error('short source');
  return {...item,body};
}
