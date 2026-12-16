import React,{useEffect,useMemo,useRef,useState} from 'react';
import {View,Text,AccessibilityInfo} from 'react-native';
import Svg,{Defs,ClipPath,Rect,Text as InkText,Path,G,Ellipse} from 'react-native-svg';
import {illustration} from './illustrations';
import {introVisuals} from './introVisuals';
import {trace,strokePath} from './drawing';
import {titleLines,titleTiming,strokeTiming} from './introBoardModel';
import type {WorkflowData} from './Workflow';

// One trusted drawing timeline. No generated executable content or timer tied to speech length.
export default function IntroBoard({data,playing,urdu,onComplete}:{data:WorkflowData;playing:boolean;urdu:boolean;onComplete:()=>void}){
 const [time,setTime]=useState(0),[reduced,setReduced]=useState(false),[width,setWidth]=useState(300);
 const done=useRef(false),callback=useRef(onComplete);callback.current=onComplete;
 const plan=useMemo(()=>{
  const lines=titleLines(data.title,urdu?22:25),writing=titleTiming(lines),titleHeight=lines.length*34+48;
  const candidates=introVisuals(data.title,data.introduction??'',data.subject);
  const size=candidates.length===1?1.6:1.2;
  const strokes=candidates.flatMap(({visual},i)=>illustration(visual).map(ink=>({...ink,points:ink.points.map(p=>({x:(candidates.length===1?120:50+i*180)+p.x*size,y:titleHeight+15+p.y*size}))})));
  const lengths=strokes.map(s=>s.points.slice(1).reduce((n,p,i)=>n+Math.hypot(p.x-s.points[i].x,p.y-s.points[i].y),0));
  const timing=strokeTiming(lengths,writing+350);
  return {lines,writing,titleHeight,strokes,timing,height:titleHeight+225,duration:timing.at(-1)?.end??writing+700,candidates};
 },[data,urdu]);
 useEffect(()=>{let active=true;AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(active)setReduced(v);}).catch(()=>{});const sub=AccessibilityInfo.addEventListener('reduceMotionChanged',setReduced);return()=>{active=false;sub.remove();};},[]);
 useEffect(()=>{setTime(0);done.current=false;},[plan]);
 useEffect(()=>{
  if(!playing||done.current)return;
  if(reduced){setTime(plan.duration);done.current=true;callback.current();return;}
  let frame=0,last=0,cancelled=false;
  const tick=(now:number)=>{if(cancelled||done.current)return;if(!last)last=now;const delta=Math.min(now-last,80);last=now;
   setTime(old=>Math.min(plan.duration,old+delta));frame=requestAnimationFrame(tick);
  };frame=requestAnimationFrame(tick);return()=>{cancelled=true;cancelAnimationFrame(frame);};
 },[playing,reduced,plan]);
 useEffect(()=>{if(time>=plan.duration&&!done.current){done.current=true;callback.current();}},[time,plan]);
 const lineDuration=plan.writing/plan.lines.length;
 const row=Math.min(plan.lines.length-1,Math.floor(time/lineDuration));
 const fraction=Math.min(1,(time-row*lineDuration)/lineDuration);
 let tip=time<plan.writing?{x:urdu?370-340*fraction:30+340*fraction,y:39+row*34}:null;
 const active=plan.timing.findIndex(s=>time>=s.start&&time<s.end);
 if(active>=0){const s=plan.timing[active],ink=plan.strokes[active],length=ink.points.slice(1).reduce((n,p,i)=>n+Math.hypot(p.x-ink.points[i].x,p.y-ink.points[i].y),0);tip=trace(ink.points,length*(time-s.start)/(s.end-s.start)).at(-1)??null;}
 return <View onLayout={e=>setWidth(Math.max(180,e.nativeEvent.layout.width))} style={{backgroundColor:'#fffefa',borderRadius:18,overflow:'hidden',borderWidth:1,borderColor:'#d9e6dd'}}>
  <Svg width="100%" height={plan.height*width/400} viewBox={`0 0 400 ${plan.height}`} accessible accessibilityLabel={data.title}>
   <Defs>{plan.lines.map((_,i)=>{const f=Math.max(0,Math.min(1,(time-i*lineDuration)/lineDuration));return <ClipPath id={'intro-line-'+i} key={i}><Rect x={urdu?370-340*f:30} y={14+i*34} width={340*f} height={38}/></ClipPath>;})}</Defs>
   {plan.lines.map((line,i)=>{const f=Math.max(0,Math.min(1,(time-i*lineDuration)/lineDuration));const words=line.split(' ');const visible=urdu?words.slice(0,Math.ceil(words.length*f)).join(' '):line.slice(0,Math.ceil(line.length*f));return <InkText key={i} x={urdu?370:30} y={40+i*34} textAnchor={urdu?'end':'start'} fontSize={Math.min(24,510/Math.max(1,line.length))} fontWeight="700" fill="#194e40">{visible}</InkText>;})}
   <Path d={`M30 ${plan.titleHeight-13} Q180 ${plan.titleHeight-6} 370 ${plan.titleHeight-13}`} stroke="#d5a33d" strokeWidth={2} fill="none" opacity={time>=plan.writing?1:0}/>
   {plan.strokes.map((ink,i)=>{const s=plan.timing[i];if(time<s.start)return null;const length=ink.points.slice(1).reduce((n,p,j)=>n+Math.hypot(p.x-ink.points[j].x,p.y-ink.points[j].y),0);return <Path key={i} d={strokePath(trace(ink.points,length*Math.min(1,(time-s.start)/(s.end-s.start))))} stroke={ink.color??'#267c65'} fill={time>=s.end?(ink.fill??'none'):'none'} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/>;})}
   {time>=plan.duration&&plan.candidates.map(({word},i)=><InkText key={i} x={plan.candidates.length===1?200:110+i*180} y={plan.titleHeight+200} textAnchor="middle" fontSize={15} fill="#3d665a">{word}</InkText>)}
   {tip&&!reduced&&<G transform={`translate(${tip.x} ${tip.y}) rotate(-32)`}><Ellipse cx={15} cy={-24} rx={8} ry={27} fill="#d9b68d" opacity={.28}/><Path d="M0 0 L-5 -13 L-5 -47 Q0 -52 5 -47 L5 -13 Z" fill="#315a67" stroke="#173641" strokeWidth={1}/><Path d="M-5 -13 L0 0 L5 -13Z" fill="#d2ae7a"/><Path d="M-1 -3 L0 0 L1 -3" stroke="#173641" strokeWidth={2}/></G>}
  </Svg>
  <Text style={{paddingHorizontal:16,paddingBottom:14,color:'#486e60',fontSize:12}}>{urdu?'تعارف سنیں — خاکہ ساتھ بنتا ہے':'Listen to the introduction · follow the pen'}</Text>
 </View>;
}
