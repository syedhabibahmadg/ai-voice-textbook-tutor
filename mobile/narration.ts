// Bounded chunks work with both device speech and the Urdu synthesis endpoint.
export function narrationChunks(text:string,limit=1800):string[]{
 const clean=text.replace(/[*#`]/g,'').trim();
 const chunks:string[]=[];let rest=clean;
 while(rest.length>limit){
  let cut=Math.max(rest.lastIndexOf('۔',limit),rest.lastIndexOf('.',limit),rest.lastIndexOf('\n',limit));
  if(cut<limit/3)cut=rest.lastIndexOf(' ',limit);
  if(cut<1)cut=limit-1;
  chunks.push(rest.slice(0,cut+1).trim());rest=rest.slice(cut+1).trim();
 }
 if(rest)chunks.push(rest);return chunks;
}
