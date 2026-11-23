import React,{useEffect,useMemo,useRef,useState} from 'react';
import {View,Text,Pressable,ScrollView,StyleSheet} from 'react-native';
import Svg,{Circle,Path} from 'react-native-svg';
import {diagram,trace} from './drawing';
export type WorkflowData={kind?:'flow'|'outline';title:string;steps:Array<{label:string;detail:string;source_id:string}>};
export default function Workflow({data,urdu=false}:{data:WorkflowData;urdu?:boolean}){
 const [width,setWidth]=useState(280),[time,setTime]=useState(0),[run,setRun]=useState(0),[paused,setPaused]=useState(false);
 const position=useRef(0),board=useRef<ScrollView>(null),lastNode=useRef(-1);
 const drawing=useMemo(()=>diagram(width,data.steps.length,data.kind==='flow'),[width,data]);
 useEffect(()=>{position.current=0;setTime(0);setPaused(false);lastNode.current=-1;board.current?.scrollTo({y:0,animated:false});},[drawing,run]);
 useEffect(()=>{
  if(paused||position.current>=drawing.duration)return;
  let frame=0,last=0,cancelled=false;
  const tick=(now:number)=>{
   if(cancelled)return;
   if(!last)last=now;
   position.current=Math.min(drawing.duration,position.current+Math.min(now-last,80));last=now;
   setTime(position.current);
   if(position.current<drawing.duration)frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);return()=>{cancelled=true;cancelAnimationFrame(frame);};
 },[drawing,run,paused]);
 const active=drawing.strokes.find(stroke=>time>=stroke.start&&time<stroke.end);
 const pen=active?trace(active.points,(time-active.start)/(active.end-active.start)*active.length).slice(-1)[0]:null;
 const completed=drawing.nodes.filter(node=>time>=node.reveal).length;
 useEffect(()=>{
  const index=active?.node??Math.max(0,completed-1);
  if(index!==lastNode.current){lastNode.current=index;board.current?.scrollTo({y:Math.max(0,(drawing.nodes[index]?.y??0)-100),animated:true});}
 },[active?.node,completed,drawing]);
 const finished=time>=drawing.duration;
 return <View style={s.panel}>
  <Text style={[s.title,urdu&&s.rtl]}>{data.title}</Text>
  <Text style={[s.hint,urdu&&s.rtl]}>{urdu?'قلم کے ساتھ خاکہ بنتے دیکھیں':'Watch the pen draw the explanation'}</Text>
  <View style={s.controls}>
   <Pressable accessibilityRole="button" onPress={()=>setRun(n=>n+1)} style={s.control}><Text style={s.controlText}>{urdu?'دوبارہ بنائیں':'Draw again'}</Text></Pressable>
   {!finished&&<Pressable accessibilityRole="button" onPress={()=>setPaused(value=>!value)} style={s.control}><Text style={s.controlText}>{paused?(urdu?'جاری رکھیں':'Resume'):(urdu?'روکیں':'Pause')}</Text></Pressable>}
  </View>
  <ScrollView ref={board} nestedScrollEnabled style={s.board} onLayout={event=>setWidth(Math.max(180,event.nativeEvent.layout.width))} accessibilityLabel={urdu?'متحرک خاکہ':'Animated drawing whiteboard'}>
   <View style={{height:drawing.height,width}}>
    <Svg width={width} height={drawing.height} viewBox={`0 0 ${width} ${drawing.height}`}>
     {drawing.strokes.map((stroke,i)=>{
      if(time<=stroke.start)return null;
      const points=trace(stroke.points,stroke.length*Math.min(1,(time-stroke.start)/(stroke.end-stroke.start)));
      return <Path key={i} d={points.map((p,j)=>`${j?'L':'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')} fill="none" stroke={stroke.node%2?'#216bb0':'#17745d'} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"/>;
     })}
     {pen&&<><Circle cx={pen.x} cy={pen.y} r={8} fill="#ffcf66" opacity={0.5}/><Circle cx={pen.x} cy={pen.y} r={3.5} fill="#b66b0d"/></>}
    </Svg>
    {drawing.nodes.map((node,i)=>time>=node.reveal&&<View key={i} pointerEvents="none" style={[s.label,{left:node.x+9,top:node.y+8,width:node.width-18,height:node.height-16}]}><Text style={[s.nodeText,urdu&&s.rtl]} numberOfLines={3}>{i+1}. {data.steps[i].label}</Text></View>)}
   </View>
  </ScrollView>
  <Text accessibilityLiveRegion="polite" style={[s.hint,urdu&&s.rtl]}>{finished?(urdu?'خاکہ مکمل':'Drawing complete'):paused?(urdu?'خاکہ رکا ہوا ہے':'Drawing paused'):(urdu?'قلم سے خاکہ بن رہا ہے…':'Drawing with the pen…')} · {completed}/{data.steps.length}</Text>
  {completed>0&&<View style={s.explanation}><Text style={[s.detail,urdu&&s.rtl]}>{data.steps[completed-1].detail}</Text></View>}
 </View>;
}
const s=StyleSheet.create({panel:{backgroundColor:'#f0f7f3',padding:16,borderRadius:22,gap:12,borderWidth:1,borderColor:'#cfe3d6'},title:{fontSize:20,fontWeight:'800',color:'#174c3b'},hint:{fontSize:13,lineHeight:21,color:'#526c5d'},controls:{flexDirection:'row',gap:12},control:{paddingHorizontal:12,paddingVertical:8,backgroundColor:'#dfede5',borderRadius:10},controlText:{fontSize:13,fontWeight:'700',color:'#246a55'},board:{height:430,backgroundColor:'#fffefa',borderRadius:12,borderWidth:1,borderColor:'#dae4da'},label:{position:'absolute',justifyContent:'center',alignItems:'stretch'},nodeText:{fontSize:16,lineHeight:23,fontWeight:'700',color:'#204c3c',textAlign:'center'},explanation:{padding:12,borderLeftWidth:3,borderColor:'#549779'},detail:{fontSize:15,lineHeight:24,color:'#345849'},rtl:{textAlign:'right',writingDirection:'rtl'}});
