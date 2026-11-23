import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import Svg,{Circle,Path} from 'react-native-svg';
import {advanceDrawing,boardCamera,diagram,trace} from './drawing';
export type WorkflowData={kind?:'flow'|'outline';title:string;steps:Array<{label:string;detail:string;source_id:string}>};
type Props={data:WorkflowData;urdu?:boolean;session:number;enabled:boolean;onStep:(index:number)=>Promise<boolean>;onComplete:()=>Promise<void>;onReplay:()=>void};
const HEIGHT=430;
export default function Workflow({data,urdu=false,session,enabled,onStep,onComplete,onReplay}:Props){
 const [width,setWidth]=useState(280),[time,setTime]=useState(0),[overview,setOverview]=useState(false),[selected,setSelected]=useState(0),[explaining,setExplaining]=useState(false);
 const [camera,setCamera]=useState({top:0,height:HEIGHT});
 const cameraRef=useRef(camera),position=useRef(0),narrated=useRef(0);
 const callbacks=useRef({onStep,onComplete});callbacks.current={onStep,onComplete};
 const drawing=useMemo(()=>diagram(width,data.steps.length,data.kind==='flow'),[width,data]);
 useLayoutEffect(()=>{position.current=0;narrated.current=0;setTime(0);setOverview(false);setSelected(0);setExplaining(false);},[drawing,session]);
 useEffect(()=>{
  if(!enabled||position.current>=drawing.duration)return;
  let frame=0,last=0,cancelled=false;
  const tick=async(now:number)=>{
   if(cancelled)return;
   if(!last)last=now;
   const next=advanceDrawing(drawing,position.current,Math.min(now-last,80),narrated.current);last=now;
   position.current=next.time;setTime(next.time);
   if(next.step!==null){
    setSelected(next.step);setExplaining(true);
    let okay=false;
    try{okay=await callbacks.current.onStep(next.step);}catch{okay=false;}
    if(cancelled)return;
    setExplaining(false);
    if(!okay)return;
    narrated.current=next.step+1;last=0;
   }
   if(next.done){setOverview(true);await callbacks.current.onComplete();return;}
   if(!cancelled)frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);return()=>{cancelled=true;cancelAnimationFrame(frame);};
 },[drawing,session,enabled]);
 const active=drawing.strokes.find(stroke=>time>=stroke.start&&time<stroke.end);
 const pen=active?trace(active.points,(time-active.start)/(active.end-active.start)*active.length).slice(-1)[0]:null;
 const completed=drawing.nodes.filter(node=>time>=node.reveal).length;
 const finished=time>=drawing.duration;
 const selection=Math.max(0,Math.min(selected,data.steps.length-1));
 const focus=finished?selection:active?.node??Math.max(0,completed-1);
 const targetTop=overview?0:Math.max(0,Math.min(drawing.height-HEIGHT,(drawing.nodes[focus]?.y??0)-80));
 const targetHeight=overview?Math.max(HEIGHT,drawing.height):HEIGHT;
 useEffect(()=>{
  let frame=0,start=0;const from=cameraRef.current;
  const move=(now:number)=>{
   if(!start)start=now;
   const progress=Math.min(1,(now-start)/800),ease=1-Math.pow(1-progress,3);
   const value={top:from.top+(targetTop-from.top)*ease,height:from.height+(targetHeight-from.height)*ease};
   cameraRef.current=value;setCamera(value);if(progress<1)frame=requestAnimationFrame(move);
  };
  frame=requestAnimationFrame(move);return()=>cancelAnimationFrame(frame);
 },[targetTop,targetHeight,session]);
 const transform=boardCamera(width,camera.height,camera.top,HEIGHT);
 return <View style={s.panel}>
  <Text style={[s.title,urdu&&s.rtl]}>{data.title}</Text>
  <Text style={[s.hint,urdu&&s.rtl]}>{urdu?'ہر قدم کا خاکہ اور آواز میں وضاحت':'Draw each step, then hear its explanation'}</Text>
  <View style={s.controls}>
   <Pressable accessibilityRole="button" onPress={onReplay} style={s.control}><Text style={s.controlText}>{urdu?'آواز کے ساتھ دوبارہ':'Replay with voice'}</Text></Pressable>
   {finished&&<Pressable accessibilityRole="button" onPress={()=>setOverview(value=>!value)} style={s.control}><Text style={s.controlText}>{overview?(urdu?'قریب سے دیکھیں':'Zoom in'):(urdu?'پورا خاکہ':'Full diagram')}</Text></Pressable>}
  </View>
  <View style={s.board} onLayout={event=>setWidth(Math.max(180,event.nativeEvent.layout.width-2))} accessibilityLabel={urdu?'متحرک خاکہ':'Animated drawing whiteboard'}>
   <Svg width={width} height={HEIGHT} viewBox={`0 ${camera.top} ${width} ${camera.height}`} preserveAspectRatio="xMidYMid meet">
    {drawing.strokes.map((stroke,i)=>{
     if(time<=stroke.start)return null;
     const points=trace(stroke.points,stroke.length*Math.min(1,(time-stroke.start)/(stroke.end-stroke.start)));
     return <Path key={i} d={points.map((p,j)=>`${j?'L':'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')} fill="none" stroke={stroke.node===selected&&explaining?'#c57d15':stroke.node%2?'#216bb0':'#17745d'} strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/>;
    })}
    {pen&&<><Circle cx={pen.x} cy={pen.y} r={8} fill="#ffcf66" opacity={0.5}/><Circle cx={pen.x} cy={pen.y} r={3.5} fill="#b66b0d"/></>}
   </Svg>
   {drawing.nodes.map((node,i)=>time>=node.reveal&&<Pressable key={i} accessibilityRole="button" accessibilityLabel={data.steps[i].label} onPress={()=>{setSelected(i);if(finished)setOverview(false);}} style={[s.label,{left:transform.left+(node.x+9)*transform.scale,top:transform.top+(node.y+8)*transform.scale,width:(node.width-18)*transform.scale,height:(node.height-16)*transform.scale}]}><Text style={[s.nodeText,{fontSize:16*transform.scale,lineHeight:23*transform.scale},urdu&&s.rtl]} numberOfLines={3}>{i+1}. {data.steps[i].label}</Text></Pressable>)}
  </View>
  <Text accessibilityLiveRegion="polite" style={[s.hint,urdu&&s.rtl]}>{finished?(overview?(urdu?'پورا خاکہ — تفصیل کے لیے کسی قدم پر دبائیں':'Full diagram — tap a step to inspect'):(urdu?'تفصیل سے دیکھیں':'Detail view')):!enabled?(urdu?'وضاحت رکی ہوئی ہے':'Lesson stopped'):explaining?(urdu?'اس قدم کی وضاحت سنیں…':'Explaining this step…'):(urdu?'قلم سے خاکہ بن رہا ہے…':'Drawing with the pen…')} · {completed}/{data.steps.length}</Text>
  {completed>0&&data.steps[selection]&&<View style={s.explanation}><Text style={[s.stepTitle,urdu&&s.rtl]}>{data.steps[selection].label}</Text><Text style={[s.detail,urdu&&s.rtl]}>{data.steps[selection].detail}</Text></View>}
 </View>;
}
const s=StyleSheet.create({panel:{backgroundColor:'#f0f7f3',padding:16,borderRadius:22,gap:12,borderWidth:1,borderColor:'#cfe3d6'},title:{fontSize:20,fontWeight:'800',color:'#174c3b'},hint:{fontSize:13,lineHeight:21,color:'#526c5d'},controls:{flexDirection:'row',flexWrap:'wrap',gap:12},control:{paddingHorizontal:12,paddingVertical:8,backgroundColor:'#dfede5',borderRadius:10},controlText:{fontSize:13,fontWeight:'700',color:'#246a55'},board:{height:HEIGHT+2,overflow:'hidden',backgroundColor:'#fffefa',borderRadius:12,borderWidth:1,borderColor:'#dae4da'},label:{position:'absolute',justifyContent:'center',alignItems:'stretch'},nodeText:{fontWeight:'700',color:'#204c3c',textAlign:'center'},explanation:{padding:12,borderLeftWidth:3,borderColor:'#549779',gap:6},stepTitle:{fontSize:16,fontWeight:'700',color:'#204c3c'},detail:{fontSize:15,lineHeight:24,color:'#345849'},rtl:{textAlign:'right',writingDirection:'rtl'}});
