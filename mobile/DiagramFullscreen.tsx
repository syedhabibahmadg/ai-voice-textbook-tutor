import {theme,Icon} from './ui';
import React,{useState} from 'react';
import {Modal,View,Text,Pressable,StyleSheet} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Svg,{Path} from 'react-native-svg';
import RealityScene from './RealityScene';
import type {RealitySpec} from './reality';
import SceneBoard from './SceneBoard';
import type {SceneDrawing} from './sceneDrawing';
import {stepLabel} from './narration';
import {Diagram} from './drawing';
import type {WorkflowData} from './Workflow';
type Props={simulation?:RealitySpec|null;scene?:SceneDrawing|null;visible:boolean;data:WorkflowData;drawing:Diagram;drawingWidth:number;urdu:boolean;onClose:()=>void;onSelect:(index:number)=>void};
export default function DiagramFullscreen({simulation,scene,visible,data,drawing,drawingWidth,urdu,onClose,onSelect}:Props){
 const [size,setSize]=useState({width:320,height:600});
 if(!visible)return null;
 const scale=Math.min(size.width/drawingWidth,size.height/drawing.height),left=(size.width-drawingWidth*scale)/2,top=(size.height-drawing.height*scale)/2;
 return <Modal visible animationType="slide" onRequestClose={onClose}><SafeAreaView style={s.root}>
  <View style={s.header}><Text style={s.title}>{data.title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close full screen" onPress={onClose} style={s.close}><Icon name="back" size={16} color="white"/><Text style={{color:'white',fontWeight:'700'}}>{urdu?'واپس':'Close'}</Text></Pressable></View>
  <Text style={s.hint}>{urdu?'کسی قدم پر دبائیں، اس کی پوری وضاحت کھل جائے گی۔':'Tap a step to open its full explanation.'}</Text>
  <View style={s.canvas} onLayout={e=>setSize({width:e.nativeEvent.layout.width,height:e.nativeEvent.layout.height})}>
   {simulation?<RealityScene spec={simulation} step={data.steps.length-1} urdu={urdu} height={Math.max(300,size.height)} quiz={scene?.spec.quiz}/>:scene?<SceneBoard quiz={false} scene={scene} time={drawing.duration} selected={0} explaining={false} pulse={1} overview urdu={urdu} session={0} height={Math.max(240,size.height-40)} onSelect={onSelect}/>:<>
   <Svg width={size.width} height={size.height} viewBox={`0 0 ${drawingWidth} ${drawing.height}`} preserveAspectRatio="xMidYMid meet">
    {drawing.strokes.map((stroke,i)=><Path key={i} d={stroke.points.map((p,j)=>`${j?'L':'M'}${p.x},${p.y}`).join(' ')} fill={stroke.fill??'none'} stroke={stroke.color??(stroke.node%2?'#216bb0':'#17745d')} strokeWidth={stroke.width??2.5} opacity={stroke.opacity??1} vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>) }
   </Svg>
   {drawing.nodes.map((node,i)=>{
    const inset=node.visual!=='none'?8:node.shape==='decision'?node.width*.22:node.shape==='concept'||node.shape==='terminal'?node.width*.13:20;
    return <Pressable key={i} accessibilityRole="button" accessibilityLabel={data.steps[i].label} onPress={()=>onSelect(i)} style={{position:'absolute',left:left+(node.x+inset)*scale,top:top+(node.y+node.labelTop)*scale,width:(node.width-2*inset)*scale,height:node.labelHeight*scale,justifyContent:'center'}}><Text numberOfLines={3} style={{fontSize:16*scale,lineHeight:23*scale,fontWeight:'700',color:'#204c3c',textAlign:urdu?'right':'center',writingDirection:urdu?'rtl':'ltr'}}>{i+1}. {stepLabel(data.steps[i].label)}</Text></Pressable>;
   })}
   {drawing.nodes.map((node,i)=>data.steps[i].formula?<Text key={'formula-'+i} style={{position:'absolute',left:left+(node.x+12)*scale,top:top+(node.y+node.formulaTop)*scale,width:(node.width-24)*scale,height:85*scale,fontSize:19*scale,lineHeight:25*scale,textAlign:'center',color:'#195a88',fontWeight:'700',writingDirection:'ltr'}} numberOfLines={3}>{data.steps[i].formula}</Text>:null)}
   </>}
  </View>
 </SafeAreaView></Modal>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:theme.bg,padding:18},header:{flexDirection:'row',gap:12,alignItems:'center'},title:{fontSize:20,fontWeight:'800',color:'#174c3b',flex:1},close:{flexDirection:'row',alignItems:'center',gap:6,padding:14,borderRadius:15,backgroundColor:theme.primary},hint:{color:'#526c5d',fontSize:14,marginVertical:14},canvas:{flex:1,overflow:'hidden',borderRadius:20,backgroundColor:'white',borderWidth:1,borderColor:theme.line}});
