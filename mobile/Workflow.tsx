import type {MathVisualSpec} from './MathVisual';
import MathLesson from './MathLesson';
import {theme,Icon} from './ui';
import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import Svg,{Circle,Path} from 'react-native-svg';
import {advanceDrawing,boardCamera,diagram,trace,Shape} from './drawing';
import {plainText,stepLabel} from './narration';
import RealityScene from './RealityScene';
import {RealitySpec,validateReality} from './reality';
import {verticalLesson} from './verticalLesson';
import SceneBoard from './SceneBoard';
import {buildScene,SceneSpec} from './sceneDrawing';
import DiagramFullscreen from './DiagramFullscreen';
import type {Visual} from './illustrations';
import {selectStepVisuals} from './visualSelection';
import IntroBoard from './IntroBoard';
export type WorkflowData={kind?:'flow'|'outline';complete_sections?:boolean;title:string;introduction?:string;conclusion?:string;subject?:string;diagram?:SceneSpec;simulation?:RealitySpec;steps:Array<{label:string;detail:string;explanation?:string;source_id:string;shape?:Shape;visual?:Visual;scene?:Visual;formula?:string;math_visual?:MathVisualSpec;cues?:Array<{text:string;targets:string[]}>}>};
export type LessonStage='idle'|'introduction'|'steps'|'conclusion'|'complete';
export type WorkflowProps={onIntroComplete?:()=>void;introTextOnly?:boolean;highlightTargets?:string[];stage?:LessonStage;data:WorkflowData;urdu?:boolean;session:number;enabled:boolean;narrationPlaying?:boolean;onStep:(index:number)=>Promise<boolean>;onComplete:()=>Promise<void>;onReplay:()=>void;onReadStep?:(index:number)=>void};
const HEIGHT=430;
export default function Workflow(props:WorkflowProps){
 const math=/^(math|mathematics)$/i.test(props.data.subject??'')&&props.data.steps.length>0&&props.data.steps.every(step=>!!step.formula);
 return math?<MathLesson {...props}/>:<VisualWorkflow {...props}/>;
}
function VisualWorkflow({onIntroComplete,introTextOnly=false,highlightTargets=[],stage='steps',data,urdu=false,session,enabled,narrationPlaying=false,onStep,onComplete,onReplay,onReadStep}:WorkflowProps){
 const [view,setView]=useState<'scene'|'map'>('map');
 const reality=useMemo(()=>validateReality(data.simulation),[data]);
 const [pulse,setPulse]=useState(1);
 const [fullscreen,setFullscreen]=useState(false),[speed,setSpeed]=useState(1.25);const speedRef=useRef(speed);speedRef.current=speed;
 const [width,setWidth]=useState(280),[time,setTime]=useState(0),[overview,setOverview]=useState(false),[selected,setSelected]=useState(0),[explaining,setExplaining]=useState(false);
 const [camera,setCamera]=useState({top:0,height:HEIGHT});
 const cameraRef=useRef(camera),position=useRef(0),narrated=useRef(0);
 const callbacks=useRef({onStep,onComplete});callbacks.current={onStep,onComplete};
 const scene=useMemo(()=>verticalLesson(data.steps,data.subject),[data]);
 const drawing=useMemo(()=>scene?.diagram??diagram(width,data.steps.length,data.kind==='flow',data.steps.map(step=>step.shape),selectStepVisuals(data.steps,data.subject),data.steps.map(step=>step.formula)),[width,data,scene]);
 useEffect(()=>{
  if(!explaining||!narrationPlaying){setPulse(1);return;}
  const start=Date.now(),timer=setInterval(()=>setPulse(.84+.16*Math.sin((Date.now()-start)/420)),80);
  return()=>clearInterval(timer);
 },[explaining,narrationPlaying]);
 useLayoutEffect(()=>{
  const start=enabled?0:drawing.duration;
  position.current=start;narrated.current=enabled?0:data.steps.length;setTime(start);setOverview(!enabled);setSelected(enabled?0:Math.max(0,data.steps.length-1));setExplaining(false);setFullscreen(false);setView('map');
 },[drawing,session]);
 useEffect(()=>{
  if(!enabled||position.current>=drawing.duration)return;
  let frame=0,last=0,cancelled=false;
  const tick=async(now:number)=>{
   if(cancelled)return;
   if(!last)last=now;
   const next=advanceDrawing(drawing,position.current,Math.min(now-last,80)*speedRef.current,narrated.current);last=now;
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
  <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12}}><View style={{flex:1,gap:6}}><Text style={{fontSize:10,letterSpacing:1.5,fontWeight:'800',color:theme.primary}}>VISUAL LESSON</Text><Text style={[s.title,urdu&&s.rtl]}>{data.title}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Expand lesson diagram" onPress={()=>setFullscreen(true)} style={{width:46,height:46,borderRadius:14,backgroundColor:theme.soft,alignItems:'center',justifyContent:'center'}}><Icon name="expand"/></Pressable></View>
  {stage==='introduction'&&<IntroBoard data={data} playing={narrationPlaying||introTextOnly} urdu={urdu} onComplete={()=>onIntroComplete?.()}/>}
  {stage!=='introduction'&&<>
  <View accessibilityLabel="Unified learning board" style={{gap:0,backgroundColor:'#fffefa',borderRadius:20,overflow:'hidden'}}>
  {reality&&<RealityScene compact height={350} spec={reality} step={selected} active={explaining&&narrationPlaying} allowExplore={!enabled} focusText={(scene?.parts.filter(p=>highlightTargets.includes(p.id)).map(p=>p.label).join(' ')||data.steps[selected]?.label)||''} urdu={urdu} quiz={undefined}/>}
  {scene?<SceneBoard scene={scene} time={time} height={finished?Math.min(720,Math.max(430,data.steps.length*110)):reality?320:430} quiz={false} selected={selected} targets={['step'+selected]} explaining={explaining} pulse={pulse} overview={overview} urdu={urdu} session={session} onSelect={index=>{setSelected(index);setOverview(false);}}/>:<View style={s.board} onLayout={event=>setWidth(Math.max(180,event.nativeEvent.layout.width-2))} accessibilityLabel={urdu?'متحرک خاکہ':'Animated drawing whiteboard'}>
   <Svg width={width} height={HEIGHT} viewBox={`0 ${camera.top} ${width} ${camera.height}`} preserveAspectRatio="xMidYMid meet">
    {drawing.strokes.map((stroke,i)=>{
     if(time<=stroke.start)return null;
     const points=trace(stroke.points,stroke.length*Math.min(1,(time-stroke.start)/(stroke.end-stroke.start)));
     return <Path key={i} d={points.map((p,j)=>`${j?'L':'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')} fill={time>=stroke.end?(stroke.fill??'none'):'none'} fillOpacity={stroke.node===selected&&explaining?pulse:1} stroke={stroke.color??(stroke.node===selected&&explaining?'#c57d15':stroke.node%2?'#216bb0':'#17745d')} strokeWidth={stroke.width??2.5} opacity={stroke.opacity??1} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/>;
    })}
    {pen&&<><Circle cx={pen.x} cy={pen.y} r={8} fill="#ffcf66" opacity={0.5}/><Circle cx={pen.x} cy={pen.y} r={3.5} fill="#b66b0d"/></>}
   </Svg>
   {drawing.nodes.map((node,i)=>{
    if(time<node.reveal)return null;
    const inset=node.visual!=='none'?8:node.shape==='decision'?node.width*.22:node.shape==='concept'||node.shape==='terminal'?node.width*.13:20;
    return <Pressable key={i} accessibilityRole="button" accessibilityLabel={data.steps[i].label} onPress={()=>{setSelected(i);if(finished)setOverview(false);}} style={[s.label,{left:transform.left+(node.x+inset)*transform.scale,top:transform.top+(node.y+node.labelTop)*transform.scale,width:(node.width-inset*2)*transform.scale,height:node.labelHeight*transform.scale}]}><Text style={[s.nodeText,{fontSize:16*transform.scale,lineHeight:23*transform.scale},urdu&&s.rtl]} numberOfLines={3}>{i+1}. {stepLabel(data.steps[i].label)}</Text></Pressable>;
   })}
   {drawing.nodes.map((node,i)=>data.steps[i].formula&&time>=node.reveal?<Text key={'formula-'+i} accessibilityLabel={'Board notation '+(i+1)} selectable style={{position:'absolute',left:transform.left+(node.x+12)*transform.scale,top:transform.top+(node.y+node.formulaTop)*transform.scale,width:(node.width-24)*transform.scale,height:85*transform.scale,fontSize:19*transform.scale,lineHeight:25*transform.scale,textAlign:'center',color:'#195a88',fontWeight:'700',writingDirection:'ltr'}} numberOfLines={3}>{data.steps[i].formula}</Text>:null)}
  </View>}
  </View>
  </>}
  {stage==='steps'&&<View style={s.explanation}><Text style={[s.stepTitle,urdu&&s.rtl]}>{stepLabel(data.steps[selection]?.label??'')}</Text><Text selectable style={[s.detail,urdu&&s.rtl]}>{plainText(data.steps[selection]?.explanation??data.steps[selection]?.detail??'')}</Text></View>}
  {stage==='conclusion'&&!!data.conclusion&&<Text selectable style={[s.detail,urdu&&s.rtl]}>{plainText(data.conclusion)}</Text>}
  <Text accessibilityLiveRegion="polite" style={s.hint}>{stage==='introduction'?(urdu?'تعارف سنیں':'Listening to the introduction'):stage==='conclusion'?(urdu?'خلاصہ سنیں':'Listening to the conclusion'):`${Math.min(selected+1,data.steps.length)} / ${data.steps.length} · ${stepLabel(data.steps[selection]?.label??'')}`}</Text>
  {stage==='complete'&&<Pressable accessibilityRole="button" accessibilityLabel="Replay lesson with voice" onPress={onReplay} style={s.control}><Text style={s.controlText}>{urdu?'آواز کے ساتھ دوبارہ دیکھیں':'Replay lesson with voice'}</Text></Pressable>}<DiagramFullscreen simulation={null} scene={scene} visible={fullscreen} data={data} drawing={drawing} drawingWidth={width} urdu={urdu} onClose={()=>setFullscreen(false)} onSelect={index=>{setSelected(index);setOverview(false);setFullscreen(false);}}/>
 </View>;
}
const s=StyleSheet.create({panel:{backgroundColor:'white',padding:16,borderRadius:22,gap:12,borderWidth:1,borderColor:theme.line},title:{fontSize:20,fontWeight:'800',color:'#174c3b'},hint:{fontSize:13,lineHeight:21,color:'#526c5d'},controls:{flexDirection:'row',flexWrap:'wrap',gap:12},control:{paddingHorizontal:12,paddingVertical:8,backgroundColor:'#dfede5',borderRadius:10},controlText:{fontSize:13,fontWeight:'700',color:'#246a55'},board:{height:HEIGHT+2,overflow:'hidden',backgroundColor:'#fffefa',borderRadius:12,borderWidth:1,borderColor:'#dae4da'},label:{position:'absolute',justifyContent:'center',alignItems:'stretch'},nodeText:{fontWeight:'700',color:'#204c3c',textAlign:'center'},explanation:{padding:12,borderLeftWidth:3,borderColor:'#549779',gap:6},stepTitle:{fontSize:16,fontWeight:'700',color:'#204c3c'},detail:{fontSize:15,lineHeight:24,color:'#345849'},rtl:{textAlign:'right',writingDirection:'rtl'}});
