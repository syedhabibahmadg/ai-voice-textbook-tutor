import {illustration,Visual} from './illustrations';
import type {Diagram,Point,Stroke} from './drawing';
export type Role='input'|'process'|'result'|'context';
export const ROLE_COLORS:Record<Role,{fill:string;ink:string}>={input:{fill:'#dcecff',ink:'#377eb5'},process:{fill:'#fff0ca',ink:'#aa751b'},result:{fill:'#daf3df',ink:'#32845c'},context:{fill:'#ece2fb',ink:'#8460b4'}};
export type ScenePart={id:string;label:string;step:number;x:number;y:number;w:number;h:number;shape:'rect'|'ellipse'|'triangle'|'icon'|'atom'|'text'|'anchor';role:Role;icon?:Visual;sides?:number[];unit?:string};
export type SceneArrow={from:string;to:string;label:string;step:number;direction:'forward'|'both'|'none';kind?:'relation'|'flow'|'force';role:Role;value?:number;unit?:string};
export type SceneSpec={version:1;parts:ScenePart[];arrows:SceneArrow[];quiz?:{prompt:string;answer:string;target:string}};
export type SceneStroke=Stroke&{partId?:string;arrowId?:number};
export type SceneText={id:string;text:string;x:number;y:number;w:number;h:number;reveal:number;partId?:string;arrowId?:number;step:number;role:Role;font?:number};
export type SceneDrawing={vertical?:boolean;diagram:Diagram;strokes:SceneStroke[];labels:SceneText[];parts:Array<ScenePart&{reveal:number}>;spec:SceneSpec;width:number;height:number};
const W=360,H=500;
const point=(x:number,y:number)=>({x,y});
const closed=(p:Point[])=>[...p,p[0]];
const ellipse=(x:number,y:number,w:number,h:number)=>Array.from({length:49},(_,i)=>point(x+w/2+Math.cos(i*Math.PI/24)*w/2,y+h/2+Math.sin(i*Math.PI/24)*h/2));
const box=(x:number,y:number,w:number,h:number)=>{
 const r=Math.min(12,w/5,h/5),p:Point[]=[];
 for(const [cx,cy,start] of [[x+w-r,y+r,-90],[x+w-r,y+h-r,0],[x+r,y+h-r,90],[x+r,y+r,180]])for(let i=0;i<=7;i++){const a=(start+i*90/7)*Math.PI/180;p.push(point(cx+r*Math.cos(a),cy+r*Math.sin(a)));}
 return closed(p);
};
const boundary=(a:ScenePart,b:ScenePart)=>{
 const cx=a.x+a.w/2,cy=a.y+a.h/2,dx=b.x+b.w/2-cx,dy=b.y+b.h/2-cy;
 const ratio=Math.min((a.w/2+2)/(Math.abs(dx)||1e-8),(a.h/2+2)/(Math.abs(dy)||1e-8));
 return point(cx+dx*ratio,cy+dy*ratio);
};
export function buildScene(spec:SceneSpec,count:number):SceneDrawing|null{
 try{
  if(spec?.version!==1||!Array.isArray(spec.parts)||!spec.parts.length||spec.parts.length>18||!Array.isArray(spec.arrows)||spec.arrows.length>24)return null;
  const parts=spec.parts.map(p=>{
   if(!p||!['rect','ellipse','triangle','icon','atom','text','anchor'].includes(p.shape)||!ROLE_COLORS[p.role]||typeof p.label!=='string'||p.label.length>160||!Number.isInteger(p.step)||p.step<1||p.step>count||![p.x,p.y,p.w,p.h].every(Number.isFinite)||p.x<0||p.y<0||p.w<4||p.h<4||p.x+p.w>100||p.y+p.h>100)throw Error('Invalid part');
   return {...p,x:p.x*W/100,y:p.y*H/100,w:p.w*W/100,h:p.h*H/100,reveal:0};
  });
  const ids=new Map(parts.map(p=>[p.id,p]));if(ids.size!==parts.length)return null;
  const strokes:SceneStroke[]=[],labels:SceneText[]=[],nodes:Diagram['nodes']=[];let clock=80;
  const add=(points:Point[],step:number,color:string,fill?:string,partId?:string,arrowId?:number,width=2.3)=>{
   const length=points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-points[i].x,p.y-points[i].y),0);
   const duration=Math.max(55,Math.min(750,length/1.3));strokes.push({points,length,start:clock,end:clock+duration,node:step-1,color,fill,partId,arrowId,width});clock+=duration;
  };
  const addHead=(from:Point,to:Point,index:number,arrow:SceneArrow)=>{
   const a=Math.atan2(to.y-from.y,to.x-from.x),size=8;
   add(closed([point(to.x-size*Math.cos(a-.5),to.y-size*Math.sin(a-.5)),to,point(to.x-size*Math.cos(a+.5),to.y-size*Math.sin(a+.5))]),arrow.step,ROLE_COLORS[arrow.role].ink,ROLE_COLORS[arrow.role].ink,undefined,index);
  };
  for(let step=1;step<=count;step++){
   const introduced=parts.filter(p=>p.step===step);
   for(const p of introduced){
    const c=ROLE_COLORS[p.role];let labelY=p.y+5,labelH=p.h-10;
    if(p.shape==='anchor'){p.reveal=clock;continue;}
    if(p.shape==='icon'){
     add(box(p.x,p.y,p.w,p.h),step,c.ink,c.fill,p.id);
     const size=Math.max(12,Math.min(p.w-14,p.h*.62)),ox=p.x+(p.w-size)/2,oy=p.y+5;
     for(const ink of illustration(p.icon??'none'))add(ink.points.map(v=>point(ox+v.x*size/100,oy+v.y*size/100)),step,ink.color??c.ink,ink.fill,p.id);
     labelY=p.y+size+7;labelH=Math.max(20,p.h-size-10);
    }else if(p.shape==='triangle'){
     let vertices=[point(p.x+8,p.y+p.h-16),point(p.x+p.w-8,p.y+p.h-16),point(p.x+p.w*.35,p.y+38)];
     if(p.sides?.length===3&&p.sides.every(v=>Number.isFinite(v)&&v>0)){
      const [base,left,right]=p.sides,tx=(left*left+base*base-right*right)/(2*base),ty=Math.sqrt(Math.max(0,left*left-tx*tx));
      if(ty>0&&base+left>right&&left+right>base&&base+right>left){
       const lo=Math.min(0,tx),span=Math.max(base,tx)-lo,scale=Math.min((p.w-30)/span,(p.h-70)/ty),ox=p.x+(p.w-span*scale)/2-lo*scale,by=p.y+p.h-20;
       vertices=[point(ox,by),point(ox+base*scale,by),point(ox+tx*scale,by-ty*scale)];
       [[0,1,base],[0,2,left],[1,2,right]].forEach(([a,b,value],i)=>labels.push({id:p.id+'side'+i,text:String(value)+(p.unit?' '+p.unit:''),x:(vertices[a].x+vertices[b].x)/2-28,y:(vertices[a].y+vertices[b].y)/2+(i===0?1:-12),w:56,h:23,reveal:0,partId:p.id,step,role:p.role,font:15}));
      }
     }
     add(closed(vertices),step,c.ink,c.fill,p.id);labelY=p.y+3;labelH=28;
    }else if(p.shape==='ellipse'||p.shape==='atom')add(ellipse(p.x,p.y,p.w,p.h),step,c.ink,c.fill,p.id);
    else if(p.shape==='rect')add(box(p.x,p.y,p.w,p.h),step,c.ink,c.fill,p.id);
    else add([point(p.x+4,p.y+p.h-3),point(p.x+p.w-4,p.y+p.h-3)],step,c.ink,undefined,p.id);
    p.reveal=clock;
    labels.push({id:p.id,text:p.label,x:p.x+4,y:labelY,w:p.w-8,h:labelH,reveal:clock,partId:p.id,step,role:p.role,font:p.shape==='atom'?22:17});
    for(const label of labels)if(label.partId===p.id&&!label.reveal)label.reveal=clock;
   }
   spec.arrows.forEach((arrow,index)=>{
    if(arrow.step!==step)return;
    const a=ids.get(arrow.from),b=ids.get(arrow.to);
    if(!a||!b||a.step>step||b.step>step||!ROLE_COLORS[arrow.role]||!['forward','both','none'].includes(arrow.direction)||typeof arrow.label!=='string')throw Error('Invalid arrow');
    let from=boundary(a,b),to=boundary(b,a);
    if(arrow.kind==='force'){
     if(!Number.isFinite(arrow.value)||arrow.value!<=0||b.shape!=='anchor')throw Error('Invalid force');
     const group=spec.arrows.filter(v=>v.kind==='force'&&v.unit===arrow.unit),max=Math.max(...group.map(v=>v.value??0));
     const dx=b.x+b.w/2-(a.x+a.w/2),dy=b.y+b.h/2-(a.y+a.h/2),len=Math.hypot(dx,dy)||1;
     const common=Math.min(125,...group.map(v=>{const start=ids.get(v.from),end=ids.get(v.to);if(!start||!end)return 0;const edge=boundary(start,end);return Math.hypot(end.x+end.w/2-edge.x,end.y+end.h/2-edge.y);}));
     const magnitude=common*arrow.value!/max;to=point(from.x+dx/len*magnitude,from.y+dy/len*magnitude);
    }
    add([from,to],step,ROLE_COLORS[arrow.role].ink,undefined,undefined,index,arrow.kind==='force'?3.5:2.3);
    if(arrow.direction!=='none')addHead(from,to,index,arrow);
    if(arrow.direction==='both')addHead(to,from,index,arrow);
    const text=arrow.label||(arrow.kind==='force'?`${arrow.value} ${arrow.unit??''}`:'');
    if(text){
     const mx=(from.x+to.x)/2,my=(from.y+to.y)/2;
     const candidates=[-44,-68,12,38,-95,65].flatMap(dy=>[0,-38,38].map(dx=>({x:Math.max(3,Math.min(W-101,mx-49+dx)),y:Math.max(2,Math.min(H-37,my+dy))})));
     const score=(v:{x:number;y:number})=>[...parts.filter(p=>p.step<=step&&p.shape!=='anchor'),...labels.filter(l=>l.step<=step)].reduce((sum,p)=>sum+Math.max(0,Math.min(v.x+98,p.x+('w' in p?p.w:0))-Math.max(v.x,p.x))*Math.max(0,Math.min(v.y+34,p.y+('h' in p?p.h:0))-Math.max(v.y,p.y)),0)+Array.from({length:15},(_,i)=>({x:from.x+(to.x-from.x)*i/14,y:from.y+(to.y-from.y)*i/14})).filter(p=>p.x>v.x&&p.x<v.x+98&&p.y>v.y&&p.y<v.y+34).length*800+Math.hypot(v.x+49-mx,v.y+17-my)*.2;
     candidates.sort((a,b)=>score(a)-score(b));const position=candidates[0];
     labels.push({id:'arrow'+index,text,...position,w:98,h:34,reveal:clock,arrowId:index,step,role:arrow.role,font:14});
    }
   });
   const visible=introduced.filter(p=>p.shape!=='anchor');const focus=visible.length?visible:parts.filter(p=>p.step<=step&&p.shape!=='anchor');
   const x=Math.min(...focus.map(p=>p.x),W/2),y=Math.min(...focus.map(p=>p.y),H/2),right=Math.max(...focus.map(p=>p.x+p.w),x+20),bottom=Math.max(...focus.map(p=>p.y+p.h),y+20);
   nodes.push({x,y,width:right-x,height:bottom-y,reveal:clock,shape:'concept',visual:'none',labelTop:0,labelHeight:0,formulaTop:0});clock+=150;
  }
  if(strokes.some(s=>s.points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y))))return null;
  return {diagram:{strokes,nodes,duration:clock,height:H},strokes,labels,parts,spec,width:W,height:H};
 }catch{return null;}
}
