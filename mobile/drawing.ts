// Turtle-style geometry: reveal each stroke by actual travelled distance.
export type Point={x:number;y:number};
export type Stroke={points:Point[];length:number;start:number;end:number;node:number};
export type Diagram={strokes:Stroke[];nodes:Array<{x:number;y:number;width:number;height:number;reveal:number}>;duration:number;height:number};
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
export function diagram(width:number,count:number,flow:boolean):Diagram{
 const strokes:Stroke[]=[],nodes:Diagram['nodes']=[];
 const x=flow?24:49,w=width-x-24,h=100,gap=65;
 let clock=120;
 const add=(points:Point[],node:number)=>{
  const length=points.slice(1).reduce((sum,p,i)=>sum+distance(points[i],p),0);
  const duration=Math.max(170,length/0.42);
  strokes.push({points,length,start:clock,end:clock+duration,node});clock+=duration;
 };
 for(let i=0;i<count;i++){
  const y=24+i*(h+gap),cx=x+w/2;
  if(flow&&i>0){
   add([{x:cx,y:y-gap},{x:cx,y:y-8}],i);
   add([{x:cx-7,y:y-17},{x:cx,y:y-8},{x:cx+7,y:y-17}],i);
  }else if(!flow){
   // Brackets show teaching points without inventing causal arrows.
   const cy=y+h/2;add(i===0?[{x:17,y:cy},{x:x-7,y:cy}]:[{x:17,y:cy-h-gap},{x:17,y:cy},{x:x-7,y:cy}],i);
  }
  add(rectangle(x,y,w,h),i);
  nodes.push({x,y,width:w,height:h,reveal:clock});clock+=550;
 }
 return {strokes,nodes,duration:clock,height:count?24+count*(h+gap)-gap+24:48};
}
