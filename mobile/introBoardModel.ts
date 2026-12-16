export function titleLines(title:string,limit=24){
 const words=title.replace(/\s+/g,' ').trim().split(' '),lines:string[]=[];let line='';
 for(const word of words){if(line&&line.length+word.length+1>limit){lines.push(line);line=word;}else line+=(line?' ':'')+word;}
 if(line)lines.push(line);return lines;
}
export function titleTiming(lines:string[]){return Math.min(5500,Math.max(1600,lines.join('').length*65));}
export function strokeTiming(lengths:number[],start:number){const durations=lengths.map(length=>Math.max(45,Math.min(450,length*2))),scale=Math.min(1,9000/(durations.reduce((a,b)=>a+b,0)||1));let t=start;return durations.map(duration=>{const begin=t;t+=duration*scale;return {start:begin,end:t};});}
