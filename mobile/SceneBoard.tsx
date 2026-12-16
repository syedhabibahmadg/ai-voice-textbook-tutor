import React,{useEffect,useRef,useState} from 'react';
import {View,Text,Pressable,StyleSheet,ScrollView} from 'react-native';
import Svg,{Path,Circle} from 'react-native-svg';
import {trace,strokePath} from './drawing';
import {SceneDrawing,ROLE_COLORS,Role} from './sceneDrawing';
type Props={quiz?:boolean;scene:SceneDrawing;time:number;selected:number;targets?:string[];explaining:boolean;pulse:number;overview:boolean;urdu:boolean;session:number;onSelect:(step:number)=>void;height?:number};
export default function SceneBoard({quiz=true,scene,time,selected,targets=[],explaining,pulse,overview,urdu,session,onSelect,height=430}:Props){
 const [width,setWidth]=useState(280),[answer,setAnswer]=useState(false),[inspect,setInspect]=useState<string|null>(null);
 const [camera,setCamera]=useState({x:0,y:0,w:scene.width,h:scene.height}),cameraRef=useRef(camera);
 const scroll=useRef<ScrollView>(null);
 const finished=time>=scene.diagram.duration;
 useEffect(()=>{setAnswer(false);setInspect(null);},[scene,session]);
 const ids=explaining&&targets.length?targets:inspect?[inspect]:scene.parts.filter(p=>p.step===selected+1&&p.shape!=='anchor').map(p=>p.id);
 const focus=scene.parts.filter(p=>ids.includes(p.id)&&p.shape!=='anchor'&&time>=p.reveal);
 const linked=scene.strokes.filter(s=>s.arrowId!==undefined&&time>=s.end&&scene.spec.arrows[s.arrowId].step<=selected+1&&(ids.includes(scene.spec.arrows[s.arrowId].from)||ids.includes(scene.spec.arrows[s.arrowId].to))).flatMap(s=>s.points);
 const x=Math.min(...focus.map(p=>p.x),...linked.map(p=>p.x),scene.width/2),y=Math.min(...focus.map(p=>p.y),...linked.map(p=>p.y),scene.height/2);
 const right=Math.max(...focus.map(p=>p.x+p.w),...linked.map(p=>p.x),x+100),bottom=Math.max(...focus.map(p=>p.y+p.h),...linked.map(p=>p.y),y+100);
 const w=overview?scene.width:Math.min(scene.width,Math.max(190,right-x+50)),h=overview?scene.height:Math.min(scene.height,Math.max(220,bottom-y+55));
 const tx=overview?0:Math.max(0,Math.min(scene.width-w,x-25)),ty=overview?0:Math.max(0,Math.min(scene.height-h,y-25));
 useEffect(()=>{
  let frame=0,start=0;const from=cameraRef.current;
  const tick=(now:number)=>{if(!start)start=now;const p=Math.min(1,(now-start)/520),ease=1-Math.pow(1-p,3);const value={x:from.x+(tx-from.x)*ease,y:from.y+(ty-from.y)*ease,w:from.w+(w-from.w)*ease,h:from.h+(h-from.h)*ease};cameraRef.current=value;setCamera(value);if(p<1)frame=requestAnimationFrame(tick);};
  frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
 },[tx,ty,w,h,session]);
 const activeNode=scene.diagram.nodes[scene.strokes.find(s=>time>=s.start&&time<s.end)?.node??selected];
 const fit=!!scene.vertical&&finished&&overview&&!inspect;
 const scale=fit?Math.min(width/scene.width,height/scene.height):scene.vertical?Math.min(width/scene.width,(height-20)/((activeNode?.height??250)+50)):Math.min(width/camera.w,height/camera.h),left=fit?(width-scene.width*scale)/2:scene.vertical?(width-scene.width*scale)/2:(width-camera.w*scale)/2-camera.x*scale,top=fit?(height-scene.height*scale)/2:scene.vertical?0:(height-camera.h*scale)/2-camera.y*scale;
 const follow=scene.strokes.find(s=>time>=s.start&&time<s.end)?.node??selected;
 useEffect(()=>{if(scene.vertical)scroll.current?.scrollTo?.({y:fit?0:Math.max(0,(scene.diagram.nodes[follow]?.y??0)*scale-10),animated:true});},[follow,scale,session,scene,fit]);
 const highlighted=(partId?:string,arrowId?:number)=>{
  if(partId)return ids.includes(partId);
  if(arrowId!==undefined){const a=scene.spec.arrows[arrowId];return ids.includes(a.from)||ids.includes(a.to);}
  return false;
 };
 const active=scene.strokes.find(s=>time>=s.start&&time<s.end),pen=active?trace(active.points,active.length*(time-active.start)/(active.end-active.start)).at(-1):null;
 const grid=Array.from({length:19},(_,i)=>`M${i*20} 0V${scene.height}`).join(' ')+Array.from({length:26},(_,i)=>`M0 ${i*20}H${scene.width}`).join(' ');
 return <View style={{gap:10}}>
  <View accessibilityLabel="Shared topic canvas" style={[s.board,{height}]} onLayout={e=>setWidth(Math.max(160,e.nativeEvent.layout.width-2))}>
   <ScrollView ref={scroll} nestedScrollEnabled scrollEnabled={!!scene.vertical&&!fit} style={{flex:1}}><View style={{height:scene.vertical&&!fit?scene.height*scale:height}}>
   <Svg width={width} height={scene.vertical&&!fit?scene.height*scale:height} viewBox={scene.vertical?`0 0 ${scene.width} ${scene.height}`:`${camera.x} ${camera.y} ${camera.w} ${camera.h}`} preserveAspectRatio="xMidYMid meet">
    <Path d={grid} fill="none" stroke="#eaf0ec" strokeWidth={.6}/>
    {scene.strokes.map((stroke,i)=>{
     if(time<=stroke.start)return null;
     const done=time>=stroke.end,points=trace(stroke.points,stroke.length*Math.min(1,(time-stroke.start)/(stroke.end-stroke.start))),hot=highlighted(stroke.partId,stroke.arrowId);
     return <Path key={i} d={strokePath(points)} fill={done?(stroke.fill??'none'):'none'} fillOpacity={hot&&explaining?pulse:1} stroke={stroke.color} strokeWidth={(stroke.width??2.3)+(hot&&explaining?1.4:0)} opacity={stroke.opacity??1} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/>;
    })}
    {pen&&<><Circle cx={pen.x} cy={pen.y} r={7} fill="#f4c86b" opacity={.5}/><Circle cx={pen.x} cy={pen.y} r={2.5} fill="#b37b24"/></>}
   </Svg>
   {scene.labels.filter(label=>time>=label.reveal).map(label=>{
    const hot=highlighted(label.partId,label.arrowId),font=Math.min(urdu?25:23,Math.max(fit?3:12,(label.font??17)*(urdu?1.12:1)*scale));
    return <View key={label.id} pointerEvents="none" style={{position:'absolute',left:left+label.x*scale,top:top+label.y*scale,width:label.w*scale,height:label.h*scale,justifyContent:'center',backgroundColor:label.arrowId!==undefined?'#fffefa':undefined,borderRadius:5}}><Text style={{fontSize:font,lineHeight:font*1.28,textAlign:'center',writingDirection:urdu?'rtl':'ltr',fontWeight:hot?'800':'600',color:ROLE_COLORS[label.role].ink}} numberOfLines={label.arrowId!==undefined?2:scene.vertical?6:4}>{label.text}</Text></View>;
   })}
   {scene.parts.filter(p=>p.shape!=='anchor'&&time>=p.reveal).map(p=><Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.label} disabled={!finished} onPress={()=>{setInspect(p.id);onSelect(p.step-1);}} style={{position:'absolute',left:left+p.x*scale,top:top+p.y*scale,width:p.w*scale,height:p.h*scale,borderWidth:inspect===p.id?2:0,borderRadius:10,borderColor:'#be8b31'}}/>)}
   </View></ScrollView>
  </View>
  <View style={s.legend}>{(Object.keys(ROLE_COLORS) as Role[]).map(role=><View key={role} style={s.key}><View style={{width:9,height:9,borderRadius:5,backgroundColor:ROLE_COLORS[role].ink}}/><Text style={s.caption}>{urdu?{input:'Input',process:'عمل',result:'نتیجہ',context:'باقی معلومات'}[role]:{input:'Input',process:'Process',result:'Result',context:'Context'}[role]}</Text></View>)}</View>
  {quiz&&finished&&scene.spec.quiz&&<View style={s.quiz}><Text style={[s.question,urdu&&{textAlign:'right'}]}>{scene.spec.quiz.prompt}</Text><Pressable accessibilityRole="button" accessibilityLabel="Reveal diagram answer" onPress={()=>{setAnswer(v=>!v);setInspect(scene.spec.quiz!.target);const part=scene.parts.find(p=>p.id===scene.spec.quiz!.target);if(part)onSelect(part.step-1);}} style={s.reveal}><Text style={s.question}>{urdu?(answer?'جواب چھپائیں':'جواب دیکھیں'):(answer?'Hide answer':'Reveal answer')}</Text></Pressable>{answer&&<Text selectable style={s.answer}>{scene.spec.quiz.answer}</Text>}</View>}
 </View>;
}
const s=StyleSheet.create({board:{overflow:'hidden',backgroundColor:'#fffefa',borderRadius:15,borderWidth:1,borderColor:'#d3e3db'},legend:{flexDirection:'row',flexWrap:'wrap',gap:12},key:{flexDirection:'row',alignItems:'center',gap:5},caption:{fontSize:11,color:'#536d67'},quiz:{padding:14,gap:10,borderRadius:15,backgroundColor:'#e5eef8'},question:{fontSize:15,lineHeight:23,fontWeight:'700',color:'#195a77'},reveal:{backgroundColor:'#fffefa',padding:10,borderRadius:10,alignSelf:'flex-start'},answer:{fontSize:16,lineHeight:25,color:'#244e40'}});
