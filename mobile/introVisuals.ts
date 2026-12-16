import rules from './subjectSceneRules.json';
import type {Visual} from './illustrations';
import {stepVisual} from './visualSelection';
export function introVisuals(title:string,introduction:string,subject=''):{visual:Visual;word:string}[]{
 const text=introduction.trim()||title;
 const domain=subject.toLowerCase().replace(/^(math|maths)$/,'mathematics');
 const matches:Array<{visual:Visual;word:string;at:number}>=[];
 for(const [pattern,visual] of (rules as Record<string,string[][]>)[domain]??[]){
  const match=new RegExp(pattern,'i').exec(text);
  if(match)matches.push({visual:visual as Visual,word:match[0],at:match.index});
 }
 if(domain==='computer'){
  for(const phrase of text.split(/(?<=[.!?۔])\s+/)){
   const visual=stepVisual({label:phrase,detail:''},subject);
   if(visual!=='none')matches.push({visual,word:phrase.length<28?phrase:'',at:text.indexOf(phrase)});
  }
  const noun=/computer|software|کمپیوٹر|سافٹ ویئر/i.exec(text);
  if(noun)matches.push({visual:'computer',word:noun[0],at:noun.index});
 }
 // The image belongs to words actually spoken in the introduction, never step labels.
 return matches.sort((a,b)=>a.at-b.at).filter((item,i,list)=>list.findIndex(v=>v.visual===item.visual)===i).slice(0,2);
}
