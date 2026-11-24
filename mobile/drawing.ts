// Turtle-style geometry: reveal each stroke by actual travelled distance.
import {illustration,Visual} from './illustrations';
export type Point={x:number;y:number};
export type Shape='terminal'|'process'|'decision'|'input'|'document'|'concept';
export type Stroke={points:Point[];length:number;start:number;end:number;node:number;fill?:string;color?:string};
export type Diagram={strokes:Stroke[];nodes:Array<{x:number;y:number;width:number;height:number;reveal:number;shape:Shape;visual:Visual;labelTop:number;labelHeight:number;formulaTop:number}>;duration:number;height:number};
export function advanceDrawing(d:Diagram,time:number,delta:number,narrated:number){
 const next=Math.min(d.duration,time+Math.max(0,delta));
 const gate=d.nodes[narrated];
 if(gate&&next>=gate.reveal)return {time:gate.reveal,step:narrated,done:false};
 return {time:next,step:null,done:next>=d.duration};
}
export function boardCamera(width:number,height:number,top:number,viewportHeight=430){
 const scale=Math.min(1,viewportHeight/height);
 return {scale,left:width*(1-scale)/2,top:(viewportHeight-height*scale)/2-top*scale};
}
const distance=(a:Point,b:Point)=>Math.hypot(b.x-a.x,b.y-a.y);
export function trace(points:Point[],travel:number):Point[]{
 if(!points.length)return [];
 const result=[points[0]];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],length=distance(a,b);
  if(travel>=length){result.push(b);travel-=length;}
  else {const ratio=length?Math.max(0,travel)/length:0;result.push({x:a.x+(b.x-a.x)*ratio,y:a.y+(b.y-a.y)*ratio});break;}
 }
 return result;
}
function rectangle(x:number,y:number,w:number,h:number):Point[]{
 const r=15,points:Point[]=[{x:x+r,y}];
 const corner=(cx:number,cy:number,from:number)=>{for(let i=0;i<=8;i++){const angle=(from+i*90/8)*Math.PI/180;points.push({x:cx+r*Math.cos(angle),y:cy+r*Math.sin(angle)});}};
 corner(x+w-r,y+r,-90);corner(x+w-r,y+h-r,0);corner(x+r,y+h-r,90);corner(x+r,y+r,180);points.push(points[0]);return points;
}
function outline(x:number,y:number,w:number,h:number,shape:Shape):Point[]{
 if(shape==='process')return rectangle(x,y,w,h);
 if(shape==='decision')return [{x:x+w/2,y},{x:x+w,y:y+h/2},{x:x+w/2,y:y+h},{x,y:y+h/2},{x:x+w/2,y}];
 if(shape==='input')return [{x:x+18,y},{x:x+w,y},{x:x+w-18,y:y+h},{x,y:y+h},{x:x+18,y}];
 if(shape==='document'){
  const points=[{x,y},{x:x+w,y},{x:x+w,y:y+h-12}];
  for(let i=0;i<=24;i++){const t=i/24;points.push({x:x+w*(1-t),y:y+h-12+Math.sin(t*Math.PI*2)*10});}
  points.push({x,y});return points;
 }
 const points=Array.from({length:49},(_,i)=>{const a=(-90+i*360/48)*Math.PI/180;return {x:x+w/2+Math.cos(a)*w/2,y:y+h/2+Math.sin(a)*h/2};});points[points.length-1]=points[0];return points;
}
export function diagram(width:number,count:number,flow:boolean,shapes:Array<Shape|undefined>=[],visuals:Array<Visual|undefined>=[],formulas:Array<string|undefined>=[]):Diagram{
 const strokes:Stroke[]=[],nodes:Diagram['nodes']=[];
 const x=flow?24:49,w=width-x-24,gap=65;
 let clock=120;
 const add=(points:Point[],node:number,fill?:string,color?:string)=>{
  const length=points.slice(1).reduce((sum,p,i)=>sum+distance(points[i],p),0);
  const duration=Math.max(70,length/0.75);
  strokes.push({points,length,start:clock,end:clock+duration,node,fill,color});clock+=duration;
 };
 let y=24,previousBottom=24,previousCenter=74;
 for(let i=0;i<count;i++){
  const visual=visuals[i]??'none',h=formulas[i]?(visual==='none'?180:280):visual==='none'?100:190,cx=x+w/2;
  if(flow&&i>0){
   add([{x:cx,y:previousBottom},{x:cx,y:y-8}],i);
   add([{x:cx-7,y:y-17},{x:cx,y:y-8},{x:cx+7,y:y-17}],i);
  }else if(!flow){
   // Brackets show teaching points without inventing causal arrows.
   const cy=y+h/2;add(i===0?[{x:17,y:cy},{x:x-7,y:cy}]:[{x:17,y:previousCenter},{x:17,y:cy},{x:x-7,y:cy}],i);
  }
  const shape=shapes[i]??(flow?(i===0||i===count-1?'terminal':'process'):'concept');
  if(visual==='none')add(outline(x,y,w,h,shape),i,['#dff3e8','#e4edff','#fff0d2','#fce1da'][i%4]);
  else{
   const size=Math.min(120,w-12),ox=x+(w-size)/2,oy=y+5;
   for(const ink of illustration(visual))add(ink.points.map(p=>({x:ox+p.x*size/100,y:oy+p.y*size/100})),i,ink.fill,ink.color);
  }
  nodes.push({x,y,width:w,height:h,reveal:clock,shape,visual,labelTop:formulas[i]&&visual==='none'?116:visual==='none'?12:130,labelHeight:formulas[i]&&visual==='none'?52:visual==='none'?76:54,formulaTop:visual==='none'?12:192});clock+=450;
  previousBottom=y+h;previousCenter=y+h/2;y+=h+gap;
 }
 return {strokes,nodes,duration:clock,height:count?y-gap+24:48};
}
