// Bounded chunks work with both device speech and the Urdu synthesis endpoint.
export function plainText(text:string){return text.replace(/\*\*([^*]+)\*\*/g,'$1').replace(/`([^`]+)`/g,'$1').replace(/^#{1,6}\s+/gm,'').trim();}
export function lessonIntroduction(text:string){return plainText(text.split(/^\s*(?:\*\*)?\d+[.)۔]\s*/m)[0]);}
export function narrationChunks(text:string,limit=1800):string[]{
 const clean=plainText(text);
 const chunks:string[]=[];let rest=clean;
 while(rest.length>limit){
  let cut=Math.max(rest.lastIndexOf('۔',limit),rest.lastIndexOf('.',limit),rest.lastIndexOf('\n',limit));
  if(cut<limit/3)cut=rest.lastIndexOf(' ',limit);
  if(cut<1)cut=limit-1;
  chunks.push(rest.slice(0,cut+1).trim());rest=rest.slice(cut+1).trim();
 }
 if(rest)chunks.push(rest);return chunks;
}

export function stepLabel(text:string){return plainText(text).replace(/^(?:\s*\d+[.)۔]\s*)+/,'').trim();}
export function lessonConclusion(text:string){
 const match=plainText(text).match(/(?:^|\n)\s*(?:Conclusion|Summary|Recap|خلاصہ|نتیجہ|Khulasa|Natija)\s*[:：]?\s*(?:\n|$)([\s\S]*)/i);
 return match?match[1].trim():'';
}
