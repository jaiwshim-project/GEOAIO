import {discover,readSource} from '../lib/dental-official-sources.mjs';
import {writeFile} from 'node:fs/promises';
const items=await discover();const result=[];
for(let i=0;i<items.length;i+=6){
 const batch=await Promise.allSettled(items.slice(i,i+6).map(readSource));
 result.push(...batch.flatMap(x=>x.status==='fulfilled'?[x.value]:[]));
}
if(result.length<10||!result.some(x=>x.url.includes('bmode=view')))throw Error('insufficient sources');
await writeFile(new URL('../rag-supplements/dental-official-catalog.json',import.meta.url),JSON.stringify(result));
console.log('Saved official pages',result.length);
