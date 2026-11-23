import React,{useEffect,useState} from 'react';
import {View,Text,Pressable,StyleSheet,Animated} from 'react-native';
export type WorkflowData={kind?:'flow'|'outline';title:string;steps:Array<{label:string;detail:string;source_id:string}>};
export default function Workflow({data,urdu=false}:{data:WorkflowData;urdu?:boolean}){
 const [visible,setVisible]=useState(0);const [run,setRun]=useState(0);
 useEffect(()=>{setVisible(0);let next=0;const timer=setInterval(()=>{next++;setVisible(next);if(next>=data.steps.length)clearInterval(timer);},650);return()=>clearInterval(timer);},[data,run]);
 return <View style={s.panel}><View style={s.top}><Text style={[s.title,urdu&&s.rtl]}>{data.title}</Text><Pressable accessibilityRole="button" onPress={()=>setRun(n=>n+1)}><Text style={s.replay}>{urdu?'دوبارہ بنائیں':'Draw again'}</Text></Pressable></View><Text style={[s.hint,urdu&&s.rtl]}>{urdu?'قدم بہ قدم سمجھیں':'Follow the explanation, step by step'}</Text>{data.steps.slice(0,visible).map((step,i)=><View key={`${run}-${i}`}>{i>0&&data.kind==='flow'&&<Text style={s.arrow}>↓</Text>}<Step label={step.label} detail={step.detail} index={i} urdu={urdu}/></View>)}{visible<data.steps.length&&<Text accessibilityLiveRegion="polite" style={s.hint}>{urdu?'خاکہ بن رہا ہے…':'Drawing…'}</Text>}</View>;
}
function Step({label,detail,index,urdu}:{label:string;detail:string;index:number;urdu:boolean}){
 const [opacity]=useState(()=>new Animated.Value(0));
 useEffect(()=>{Animated.timing(opacity,{toValue:1,duration:450,useNativeDriver:true}).start();},[opacity]);
 return <Animated.View style={[s.box,{opacity,transform:[{translateY:opacity.interpolate({inputRange:[0,1],outputRange:[12,0]})}]}]}><Text style={s.number}>{index+1}</Text><View style={{flex:1,gap:6}}><Text style={[s.label,urdu&&s.rtl]}>{label}</Text><Text style={[s.detail,urdu&&s.rtl]}>{detail}</Text></View></Animated.View>;
}
const s=StyleSheet.create({panel:{backgroundColor:'#f0f7f3',padding:20,borderRadius:22,gap:12,borderWidth:1,borderColor:'#cfe3d6'},top:{gap:12},title:{fontSize:20,fontWeight:'800',color:'#174c3b'},replay:{fontSize:13,fontWeight:'700',color:'#246a55'},hint:{fontSize:13,lineHeight:21,color:'#62796c'},box:{backgroundColor:'white',padding:16,borderRadius:16,borderWidth:1,borderColor:'#b9d9c8',flexDirection:'row',gap:12},number:{fontSize:14,fontWeight:'800',color:'#247052',backgroundColor:'#e1f2e7',width:28,height:28,textAlign:'center',borderRadius:14,paddingTop:4},label:{fontSize:16,fontWeight:'700',color:'#204c3c'},detail:{fontSize:14,lineHeight:23,color:'#4b6657'},arrow:{fontSize:28,color:'#549779',textAlign:'center',lineHeight:36},rtl:{textAlign:'right',writingDirection:'rtl'}});
