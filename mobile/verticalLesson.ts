import {illustration,Visual} from './illustrations';
import {stepVisual} from './visualSelection';
import type {SceneDrawing,SceneStroke,SceneText,ScenePart,SceneSpec,Role} from './sceneDrawing';
import {ROLE_COLORS} from './sceneDrawing';
import type {Diagram,Point,Shape} from './drawing';
type Step={detail?:string;scene?:Visual;visual?:Visual;label:string;shape?:Shape;formula?:string};
export function verticalShape(step:Step,index:number,count:number):Shape{
 if(index===0||index===count-1)return 'terminal';
 const s=step.label.toLowerCase();
 if(/check|test|verify|compare|جانچ|چیک/.test(s))return 'decision';
 if(/given|input|identify|دیے|معلوم/.test(s))return 'input';
 if(/law|formula|plan|design|قانون|فارمول|خاکہ/.test(s)||step.formula)return 'document';
 if(/define|meaning|mass|concept|تعریف|کمیت/.test(s))return 'concept';
 return step.shape??'process';
}
export function verticalLesson(steps:Step[],subject=''):SceneDrawing{
 const strokes:SceneStroke[]=[],labels:SceneText[]=[],parts:SceneDrawing['parts']=[],nodes:Diagram['nodes']=[];let time=90;
 const width=360,x=40,w=280,gap=72;
 const add=(points:Point[],index:number,fill?:string,color?:string)=>{const length=points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-points[i].x,p.y-points[i].y),0),duration=Math.max(180,length*2.2);strokes.push({points,length,start:time,end:time+duration,node:index,partId:'step'+index,fill,color:color??ROLE_COLORS[(index===0?'input':index===steps.length-1?'result':'process')].ink,width:2.4});time+=duration;};
 let y=25,previousBottom=0;
 steps.forEach((step,i)=>{
  const visual=stepVisual({...step,detail:step.detail??''},subject),hasIcon=illustration(visual).length>0;
  const shape=verticalShape(step,i,steps.length),h=hasIcon?(shape==='decision'?340:250):shape==='decision'?174:144,cx=180,role:Role=i===0?'input':i===steps.length-1?'result':'process';
  if(i){add([{x:cx,y:previousBottom},{x:cx,y:y-8}],i);add([{x:cx-7,y:y-19},{x:cx,y:y-8},{x:cx+7,y:y-19}],i);}
  let outline:Point[]=[];
  if(shape==='decision')outline=[{x:cx,y},{x:x+w,y:y+h/2},{x:cx,y:y+h},{x,y:y+h/2},{x:cx,y}];
  else if(shape==='input')outline=[{x:x+25,y},{x:x+w,y},{x:x+w-25,y:y+h},{x,y:y+h},{x:x+25,y}];
  else if(shape==='concept'||shape==='terminal'){
   const radius=shape==='terminal'?h/2:0;
   if(radius){for(let j=0;j<=24;j++){const a=(-90+j*180/24)*Math.PI/180;outline.push({x:x+w-radius+Math.cos(a)*radius,y:y+radius+Math.sin(a)*radius});}for(let j=0;j<=24;j++){const a=(90+j*180/24)*Math.PI/180;outline.push({x:x+radius+Math.cos(a)*radius,y:y+radius+Math.sin(a)*radius});}}
   else for(let j=0;j<=64;j++){const a=j*Math.PI/32;outline.push({x:cx+Math.cos(a)*w/2,y:y+h/2+Math.sin(a)*h/2});}
   outline.push(outline[0]);
  }else if(shape==='document'){
   outline=[{x,y},{x:x+w,y},{x:x+w,y:y+h-10}];for(let j=0;j<=32;j++){const t=j/32;outline.push({x:x+w*(1-t),y:y+h-10+Math.sin(t*2*Math.PI)*8});}outline.push(outline[0]);
  }else outline=[{x:x+10,y},{x:x+w-10,y},{x:x+w,y:y+10},{x:x+w,y:y+h-10},{x:x+w-10,y:y+h},{x:x+10,y:y+h},{x,y:y+h-10},{x,y:y+10},{x:x+10,y}];
  add(outline,i,ROLE_COLORS[role].fill);
  if(hasIcon){const size=shape==='decision'?64:82,oy=y+(shape==='decision'?65:32),ox=cx-size/2;for(const ink of illustration(visual))add(ink.points.map(p=>({x:ox+p.x*size/100,y:oy+p.y*size/100})),i,ink.fill,ink.color);}
  const part={id:'step'+i,label:step.label,step:i+1,x,y,w,h,shape:'rect' as const,role,reveal:time};parts.push(part);
  const inset=hasIcon?(shape==='decision'||shape==='concept'||shape==='terminal'?70:25):shape==='decision'?58:shape==='concept'||shape==='terminal'?38:25;
  const labelTop=hasIcon?(shape==='decision'?145:138):18,labelHeight=hasIcon?92:h-36;
  labels.push({id:part.id,text:(i+1)+'. '+step.label.replace(/^\s*\d+[.)]\s*/,''),x:x+inset,y:y+labelTop,w:w-inset*2,h:labelHeight,reveal:time,partId:part.id,step:i+1,role,font:step.label.length>55?13:16});
  nodes.push({x,y,width:w,height:h,reveal:time,shape,visual,labelTop,labelHeight,formulaTop:0});time+=240;previousBottom=y+h;y+=h+gap;
 });
 const spec:SceneSpec={version:1,parts:parts as ScenePart[],arrows:[]};
 return {vertical:true,width,height:y-gap+25,diagram:{strokes,nodes,duration:time,height:y-gap+25},strokes,labels,parts,spec};
}
