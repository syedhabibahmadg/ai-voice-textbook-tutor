// Whiteboard drawing engine (v2) — drop-in replacement for the original drawing.ts.
//
// Fully backward compatible: Workflow.tsx and DiagramFullscreen.tsx keep working unchanged.
// Every public export of the old file (Point, Shape, Stroke, Diagram, advanceDrawing,
// boardCamera, trace, diagram) keeps its name, signature and meaning. New fields are optional.
//
// What is better for the student:
//  * Colour has a MEANING: every shape type (start/end, input, process, decision, document,
//    idea) has its own colour, identical in every lesson, so children learn the pattern.
//  * Flow arrows are proper filled arrows with a start dot, not thin chevrons.
//  * Illustrations sit on a "card" together with their label, and are drawn bigger.
//  * Formulas get their own highlighted box so they are not lost on the board.
//  * Outlines have a gentle hand-drawn wobble (real whiteboard feel); shapes follow the
//    flowchart standard (pill for start/end, diamond for decision, parallelogram for input).
//  * Soft shadows appear after a shape is finished (depth, no ghost outline while drawing).
//  * "Outline" mode gets a numbered-dot spine instead of anonymous brackets.
//  * Hardened: never returns NaN/Infinity, works with 0 steps, tiny widths, odd inputs.
//  * New helpers: penAt, nodeAt, strokePath, diagramToSvg (export / share / tests), diagramSummary.
import {illustration,Visual} from './illustrations';

export type Point={x:number;y:number};
export type Shape='terminal'|'process'|'decision'|'input'|'document'|'concept';
export type Stroke={points:Point[];length:number;start:number;end:number;node:number;fill?:string;color?:string;width?:number;opacity?:number};
export type Diagram={strokes:Stroke[];nodes:Array<{x:number;y:number;width:number;height:number;reveal:number;shape:Shape;visual:Visual;labelTop:number;labelHeight:number;formulaTop:number}>;duration:number;height:number};

// ---------------------------------------------------------------- tuning knobs
/** Pixels of hand-drawn wobble on outlines. 0 = perfectly straight lines. */
export const ROUGHNESS=1.1;
/** Drawing speed: milliseconds of pen time per pixel is 1/PEN_SPEED. */
const PEN_SPEED=0.75;
const MIN_STROKE_MS=70;
const PAUSE_AFTER_NODE=450;
const LABEL_HEIGHT=54;

/** One colour per MEANING. Same in every lesson. */
export const SHAPE_STYLE:Record<Shape,{fill:string;ink:string;name:string}>={
 terminal:{fill:'#d8f1e2',ink:'#2f7d5b',name:'start / end'},
 input:{fill:'#dde9ff',ink:'#3b6fb5',name:'information in / out'},
 process:{fill:'#fff1d6',ink:'#b07a1a',name:'action'},
 decision:{fill:'#fde0d8',ink:'#c0553a',name:'check / choice'},
 document:{fill:'#ece3fb',ink:'#7455b8',name:'plan / record'},
 concept:{fill:'#e0f3f0',ink:'#2a8577',name:'idea / definition'},
};
const CARD_FILL='#f7faf6',CARD_EDGE='#cfdcd2',CONNECTOR='#5f7f70',SHADOW='#e3e8e2',FORMULA_FILL='#eaf3fb',FORMULA_EDGE='#9cc2e0';

// ---------------------------------------------------------------- small utilities
const finite=(n:number,fallback=0)=>Number.isFinite(n)?n:fallback;
const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n));
const distance=(a:Point,b:Point)=>Math.hypot(b.x-a.x,b.y-a.y);
const pt=(x:number,y:number):Point=>({x,y});
const pathLength=(points:Point[])=>{let sum=0;for(let i=1;i<points.length;i++)sum+=distance(points[i-1],points[i]);return sum;};

export function advanceDrawing(d:Diagram,time:number,delta:number,narrated:number){
 const next=Math.min(d.duration,finite(time)+Math.max(0,finite(delta)));
 const gate=d.nodes[narrated];
 if(gate&&next>=gate.reveal)return {time:gate.reveal,step:narrated,done:false};
 return {time:next,step:null,done:next>=d.duration};
}
export function boardCamera(width:number,height:number,top:number,viewportHeight=430){
 const safeHeight=Math.max(1,finite(height,1));
 const scale=Math.min(1,viewportHeight/safeHeight);
 return {scale,left:width*(1-scale)/2,top:(viewportHeight-safeHeight*scale)/2-top*scale};
}
export function trace(points:Point[],travel:number):Point[]{
 if(!points.length)return [];
 let remaining=finite(travel);
 const result=[points[0]];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],length=distance(a,b);
  if(remaining>=length){result.push(b);remaining-=length;}
  else {const ratio=length?Math.max(0,remaining)/length:0;result.push({x:a.x+(b.x-a.x)*ratio,y:a.y+(b.y-a.y)*ratio});break;}
 }
 return result;
}
/** SVG path data for a list of points. */
export function strokePath(points:Point[],digits=2):string{
 return points.map((p,j)=>`${j?'L':'M'}${p.x.toFixed(digits)},${p.y.toFixed(digits)}`).join(' ');
}
/** Where the pen tip is at `time` (null when the pen is lifted). */
export function penAt(d:Diagram,time:number):Point|null{
 const active=d.strokes.find(s=>s.end-s.start>2&&time>=s.start&&time<s.end);
 if(!active)return null;
 const t=trace(active.points,(time-active.start)/(active.end-active.start)*active.length);
 return t.length?t[t.length-1]:null;
}
/** Which node contains the board point (x,y)? -1 when none. Useful for tap handling. */
export function nodeAt(d:Diagram,x:number,y:number):number{
 return d.nodes.findIndex(n=>x>=n.x&&x<=n.x+n.width&&y>=n.y&&y<=n.y+n.height);
}
export function diagramSummary(d:Diagram){
 return {nodes:d.nodes.length,strokes:d.strokes.length,seconds:Math.round(d.duration/100)/10,height:Math.round(d.height)};
}

// ---------------------------------------------------------------- hand-drawn feel
/** Subdivide a polyline and add smooth, deterministic wobble. Endpoints stay exactly fixed. */
function roughen(points:Point[],seed:number,amp=ROUGHNESS):Point[]{
 if(amp<=0||points.length<2)return points;
 const total=pathLength(points);
 if(total<8)return points;
 const dense:Point[]=[points[0]];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],len=distance(a,b),parts=Math.max(1,Math.round(len/14));
  for(let k=1;k<=parts;k++)dense.push(pt(a.x+(b.x-a.x)*k/parts,a.y+(b.y-a.y)*k/parts));
 }
 let travelled=0;
 return dense.map((p,i)=>{
  if(i>0)travelled+=distance(dense[i-1],p);
  const prev=dense[Math.max(0,i-1)],next=dense[Math.min(dense.length-1,i+1)];
  const dx=next.x-prev.x,dy=next.y-prev.y,norm=Math.hypot(dx,dy)||1;
  const taper=Math.sin(Math.PI*clamp(travelled/total,0,1)); // 0 at both ends => closed shapes still close
  const wobble=(Math.sin(travelled*0.085+seed)+0.6*Math.sin(travelled*0.21+seed*2.3))/1.6*amp*taper;
  return pt(p.x-dy/norm*wobble,p.y+dx/norm*wobble);
 });
}

// ---------------------------------------------------------------- shape outlines
function arc(points:Point[],cx:number,cy:number,rx:number,ry:number,from:number,to:number,steps:number){
 for(let i=0;i<=steps;i++){const a=(from+(to-from)*i/steps)*Math.PI/180;points.push(pt(cx+rx*Math.cos(a),cy+ry*Math.sin(a)));}
}
function rectangle(x:number,y:number,w:number,h:number,radius=15):Point[]{
 const r=Math.max(2,Math.min(radius,w/2-1,h/2-1)),points:Point[]=[pt(x+r,y)];
 arc(points,x+w-r,y+r,r,r,-90,0,8);arc(points,x+w-r,y+h-r,r,r,0,90,8);arc(points,x+r,y+h-r,r,r,90,180,8);arc(points,x+r,y+r,r,r,180,270,8);
 points.push(points[0]);return points;
}
/** Flowchart start/end: a pill. */
function pill(x:number,y:number,w:number,h:number):Point[]{
 const r=Math.min(h/2,w/2-1),points:Point[]=[pt(x+r,y)];
 arc(points,x+w-r,y+r,r,r,-90,90,14);arc(points,x+r,y+r,r,r,90,270,14);
 points.push(points[0]);return points;
}
function ellipse(x:number,y:number,w:number,h:number):Point[]{
 const points=Array.from({length:49},(_,i)=>{const a=(-90+i*360/48)*Math.PI/180;return pt(x+w/2+Math.cos(a)*w/2,y+h/2+Math.sin(a)*h/2);});
 points[points.length-1]=points[0];return points;
}
function outline(x:number,y:number,w:number,h:number,shape:Shape):Point[]{
 if(shape==='process')return rectangle(x,y,w,h);
 if(shape==='terminal')return pill(x,y,w,h);
 if(shape==='decision')return [pt(x+w/2,y),pt(x+w,y+h/2),pt(x+w/2,y+h),pt(x,y+h/2),pt(x+w/2,y)];
 if(shape==='input'){const k=Math.min(18,w/6);return [pt(x+k,y),pt(x+w,y),pt(x+w-k,y+h),pt(x,y+h),pt(x+k,y)];}
 if(shape==='document'){
  const points=[pt(x,y),pt(x+w,y),pt(x+w,y+h-12)];
  for(let i=0;i<=24;i++){const t=i/24;points.push(pt(x+w*(1-t),y+h-12+Math.sin(t*Math.PI*2)*10));}
  points.push(pt(x,y));return points;
 }
 return ellipse(x,y,w,h);
}
/** Same outline pushed down-right: used for the soft shadow. */
const shifted=(points:Point[],dx:number,dy:number)=>points.map(p=>pt(p.x+dx,p.y+dy));

// ---------------------------------------------------------------- diagram builder
export function diagram(width:number,count:number,flow:boolean,shapes:Array<Shape|undefined>=[],visuals:Array<Visual|undefined>=[],formulas:Array<string|undefined>=[]):Diagram{
 const strokes:Stroke[]=[],nodes:Diagram['nodes']=[];
 const safeWidth=Math.max(160,finite(width,280));
 const total=Math.max(0,Math.floor(finite(count)));
 const x=flow?24:49,w=Math.max(100,safeWidth-x-24),gap=65;
 let clock=120;
 /** A stroke the pen draws at normal speed (clock advances). */
 const add=(points:Point[],node:number,fill?:string,color?:string,width?:number)=>{
  const length=pathLength(points);
  const duration=Math.max(MIN_STROKE_MS,length/PEN_SPEED);
  strokes.push({points,length,start:clock,end:clock+duration,node,fill,color,width});clock+=duration;
 };
 /** A background element that simply appears (no pen time, clock does not move). */
 const place=(points:Point[],node:number,fill:string,color:string,at=clock,opacity?:number)=>{
  strokes.push({points,length:pathLength(points),start:at,end:at+1,node,fill,color,opacity});
 };
 let y=24,previousBottom=24,previousCenter=74;
 for(let i=0;i<total;i++){
  const visual=visuals[i]??'none',formula=formulas[i];
  const shape=shapes[i]??(flow?(i===0||i===total-1?'terminal':'process'):'concept');
  const style=SHAPE_STYLE[shape]??SHAPE_STYLE.process;
  const hasVisual=visual!=='none';
  // Illustration size grows with the board (was fixed at 120): students see more detail.
  const size=hasVisual?clamp(w-40,90,150):0;
  const labelTop=formula&&!hasVisual?116:hasVisual?size+16:12;
  const labelHeight=formula&&!hasVisual?52:hasVisual?LABEL_HEIGHT:76;
  const formulaTop=hasVisual?labelTop+LABEL_HEIGHT+8:12;
  const h=hasVisual?(formula?formulaTop+95:labelTop+LABEL_HEIGHT+12):formula?180:100;
  const cx=x+w/2;
  const seed=i*1.7+w*0.013;

  // --- connector from the previous node
  if(flow&&i>0){
   const from=pt(cx,previousBottom),tip=pt(cx,y-3);
   place([pt(cx-4,previousBottom-4),pt(cx+4,previousBottom-4),pt(cx+4,previousBottom+4),pt(cx-4,previousBottom+4),pt(cx-4,previousBottom-4)],i,CONNECTOR,CONNECTOR);
   add(roughen([from,pt(cx,y-14)],seed+9,0.6),i,undefined,CONNECTOR,3);
   add([pt(cx-9,y-16),tip,pt(cx+9,y-16),pt(cx-9,y-16)],i,CONNECTOR,CONNECTOR,2);
  }else if(!flow){
   // Numbered-dot spine: shows teaching points in order without inventing causal arrows.
   const cy=y+h/2;
   if(i>0)add([pt(17,previousCenter+8),pt(17,cy-8)],i,undefined,CONNECTOR,3);
   add(ellipse(9,cy-8,16,16),i,style.fill,style.ink,2.5);
   add([pt(25,cy),pt(x-7,cy)],i,undefined,CONNECTOR,2.5);
  }

  // --- the shape itself
  if(!hasVisual){
   const path=roughen(outline(x,y,w,h,shape),seed);
   const under=strokes.length;
   add(path,i,style.fill); // outline colour left undefined so Workflow can highlight it while explaining
   // Shadow is inserted UNDER the shape in paint order but only appears once the shape is finished.
   const shade=shifted(path,3,4);
   strokes.splice(under,0,{points:shade,length:pathLength(shade),start:clock,end:clock+1,node:i,fill:SHADOW,color:SHADOW});
  }else{
   const card=rectangle(x,y,w,h,18);
   place(card,i,CARD_FILL,CARD_EDGE,clock);
   const ox=x+(w-size)/2,oy=y+8;
   for(const ink of illustration(visual))add(ink.points.map(p=>pt(ox+p.x*size/100,oy+p.y*size/100)),i,ink.fill,ink.color);
  }
  // --- formula gets its own highlighted box
  if(formula){
   const box=rectangle(x+8,y+formulaTop-5,w-16,hasVisual?h-formulaTop-4:82,12);
   place(box,i,FORMULA_FILL,FORMULA_EDGE,clock);
  }
  nodes.push({x,y,width:w,height:h,reveal:clock,shape,visual,labelTop,labelHeight,formulaTop});
  clock+=PAUSE_AFTER_NODE;
  previousBottom=y+h;previousCenter=y+h/2;y+=h+gap;
 }
 return {strokes,nodes,duration:clock,height:total?y-gap+24:48};
}

// ---------------------------------------------------------------- export / share / tests
/**
 * Render the diagram (optionally only up to `time`) to a standalone SVG string.
 * Use it to export or share a lesson as an image, for screenshots in tests, or for the web build.
 */
export function diagramToSvg(d:Diagram,width:number,opts:{time?:number;labels?:string[];formulas?:Array<string|undefined>;rtl?:boolean}={}):string{
 const time=opts.time??d.duration,rtl=!!opts.rtl,esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 const out:string[]=[`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${Math.ceil(d.height)}" viewBox="0 0 ${width} ${Math.ceil(d.height)}"><rect width="100%" height="100%" fill="#fffefa"/>`];
 d.strokes.forEach(s=>{
  if(time<=s.start)return;
  const done=time>=s.end,points=done?s.points:trace(s.points,s.length*clamp((time-s.start)/(s.end-s.start),0,1));
  out.push(`<path d="${strokePath(points)}" fill="${done&&s.fill?s.fill:'none'}" fill-opacity="${s.opacity??1}" stroke="${s.color??(s.node%2?'#216bb0':'#17745d')}" stroke-width="${s.width??2.5}" stroke-linecap="round" stroke-linejoin="round"/>`);
 });
 const wrap=(text:string,chars:number)=>{const lines:string[]=[];let line='';for(const word of text.split(/\s+/)){if((line+' '+word).trim().length>chars&&line){lines.push(line);line=word;}else line=(line+' '+word).trim();}if(line)lines.push(line);return lines.slice(0,3);};
 d.nodes.forEach((n,i)=>{
  if(time<n.reveal)return;
  const label=opts.labels?.[i];
  if(label){
   const lines=wrap(`${i+1}. ${label}`,Math.max(8,Math.floor((n.width-24)/8.6))),top=n.y+n.labelTop+n.labelHeight/2-(lines.length-1)*11.5;
   lines.forEach((line,k)=>out.push(`<text x="${n.x+n.width/2}" y="${top+k*23+5}" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="700" fill="#204c3c" direction="${rtl?'rtl':'ltr'}">${esc(line)}</text>`));
  }
  const formula=opts.formulas?.[i];
  if(formula)wrap(formula,Math.max(8,Math.floor((n.width-24)/10))).forEach((line,k)=>out.push(`<text x="${n.x+n.width/2}" y="${n.y+n.formulaTop+19+k*25}" text-anchor="middle" font-family="sans-serif" font-size="19" font-weight="700" fill="#195a88">${esc(line)}</text>`));
 });
 out.push('</svg>');
 return out.join('');
}
