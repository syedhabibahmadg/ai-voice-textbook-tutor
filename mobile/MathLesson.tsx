import {Motion} from './Motion';
import MathVisual from './MathVisual';
import EquationInk,{penTime} from './EquationInk';
import React,{useEffect,useRef,useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import {theme,Icon} from './ui';
import type {WorkflowProps} from './Workflow';

export default function MathLesson({data,stage='steps',session,enabled,urdu=false,onStep,onComplete,onReplay,onIntroComplete,onReadStep}:WorkflowProps){
 const [selected,setSelected]=useState(0),[progress,setProgress]=useState(0),[stalled,setStalled]=useState(false);
 const [speed,setSpeed]=useState(1),[hold,setHold]=useState(false),[history,setHistory]=useState(false);
 const introduced=useRef<WorkflowProps['data']|null>(null);
 const refs=useRef({onStep,onComplete,onIntroComplete,speed,hold});
 refs.current={onStep,onComplete,onIntroComplete,speed,hold};
 const finished=stage==='complete'||stage==='conclusion'||(stage==='idle'&&!enabled);
 useEffect(()=>{
  if(stage!=='introduction'&&stage!=='steps'){introduced.current=null;return;}
  let frame=0,disposed=false,index=0,elapsed=0,last=0;
  setProgress(0);setSelected(0);setStalled(false);setHistory(false);setHold(false);
  const intro=stage==='introduction';
  if(!enabled&&!intro)return;
  const tick=async(now:number)=>{
   if(disposed)return;
   if(index===0&&!intro&&introduced.current===data)elapsed=penTime(data.steps[0].formula||'');
   if(!refs.current.hold)elapsed+=last?Math.min(100,now-last)*refs.current.speed:0;
   last=now;
   const duration=penTime(data.steps[index].formula||'');
   const fraction=Math.min(1,elapsed/duration);
   setProgress(fraction);
   if(fraction<1||refs.current.hold){frame=requestAnimationFrame(tick);return;}
   if(intro){introduced.current=data;refs.current.onIntroComplete?.();return;}
   let okay=false;
   try{okay=await refs.current.onStep(index);}catch{okay=false;}
   if(disposed)return;
   if(!okay){setStalled(true);return;}
   // Give silent lessons enough time for the manipulatives and completed line to be read.
   const rest=data.steps[index].math_visual?2400:1450;
   let waited=0;
   const next=(timestamp:number)=>{
    if(!refs.current.hold)waited+=Math.max(0,timestamp-last)*refs.current.speed;
    last=timestamp;
    if(disposed)return;
    if(refs.current.hold||waited<rest){frame=requestAnimationFrame(next);return;}
    index++;
    if(index>=data.steps.length){void refs.current.onComplete();return;}
    elapsed=0;last=0;setProgress(0);setSelected(index);frame=requestAnimationFrame(tick);
   };
   frame=requestAnimationFrame(next);
  };
  frame=requestAnimationFrame(tick);
  return()=>{disposed=true;cancelAnimationFrame(frame);};
 },[data,session,enabled,stage]);
 const button=(label:string,action:()=>void)=><Pressable onPress={action} accessibilityRole="button" accessibilityLabel={label} style={s.control}><Text style={s.controlText}>{label}</Text></Pressable>;
 const steps=data.steps;
 const current=steps[selected]??steps[0];
 function line(index:number,live:boolean){
  const step=steps[index],formula=step.formula||'',full=!live||progress>=1;
  return <View key={index} style={[s.row,live&&s.active]}>
   <View style={s.header}><View style={s.number}><Text style={s.numberText}>{index+1}</Text></View>
    <Text style={[s.label,{flex:1},urdu&&s.rtl]}>{step.label}</Text></View>
   {live&&/^[\d\sxyabcfDdresiu₁₂²³.,:;^()=×÷+−*\/%√±<>≈≠-]+$/.test(formula)
     ?<EquationInk formula={formula} progress={progress}/>
     :<Text selectable accessibilityLabel={'Calculation step '+(index+1)} style={s.equation}>{full?formula:formula.slice(0,Math.floor(progress*formula.length))}</Text>}
   {full&&step.math_visual&&<MathVisual spec={step.math_visual} urdu={urdu}/>}
   {full&&<Text style={[s.detail,urdu&&s.rtl]}>{step.detail}</Text>}
   {finished&&onReadStep&&<Pressable accessibilityRole="button" accessibilityLabel={'Read calculation step '+(index+1)} disabled={enabled} onPress={()=>onReadStep(index)} style={s.read}><Icon name="play" size={14} color={theme.primary}/><Text style={s.readText}>{urdu?'اس قدم کی وضاحت سنیں':'Hear this step'}</Text></Pressable>}
  </View>;
 }
 return <View style={s.board} accessibilityLabel="Worked mathematics board">
  <View style={s.header}><Text style={[s.title,{flex:1},urdu&&s.rtl]}>{data.title}</Text><Text style={s.eyebrow}>{finished?steps.length:selected+1} / {steps.length}</Text></View>
  <View style={{flexDirection:'row',gap:4}}>{steps.map((_,i)=><View key={i} style={{flex:1,height:5,borderRadius:4,backgroundColor:finished||i<selected?theme.primary:i===selected?'#7BC9A6':theme.line}}/>)}</View>
  {!finished&&<>
   <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
    {button(hold?(urdu?'جاری رکھیں':'Resume pen'):(urdu?'قلم روکیں':'Pause pen'),()=>setHold(v=>!v))}
    {button((urdu?'رفتار ':'Pen ')+speed+'×',()=>setSpeed(v=>v===1?2:v===2?0.5:1))}
    {selected>0&&button(history?(urdu?'چھپائیں':'Hide earlier'):(urdu?'پچھلے قدم':'Earlier steps'),()=>setHistory(v=>!v))}
   </View>
   {selected>0&&<Text numberOfLines={2} style={{fontSize:16,fontWeight:'600',color:theme.muted,writingDirection:'ltr'}}>{steps[0].formula}</Text>}
   {current&&<Motion token={selected}>{line(selected,true)}</Motion>}
   <Text accessibilityLiveRegion="polite" style={[s.hint,urdu&&s.rtl]}>{stalled?(urdu?'آواز رک گئی ہے۔':'Voice paused.'):hold?(urdu?'قلم رکا ہوا ہے۔':'Pen paused'):progress<1?(urdu?'حساب لکھ رہے ہیں…':'Drawing this calculation…'):(urdu?'اس قدم کی وضاحت':'Explaining this step…')}</Text>
   {history&&steps.slice(0,selected).map((_,i)=>line(i,false))}
  </>}
  {finished&&<>
   <Pressable accessibilityRole="button" accessibilityLabel={urdu?'حل دوبارہ دیکھیں':'Replay lesson with voice'} onPress={onReplay} style={s.control}><Text style={s.controlText}>{urdu?'حل دوبارہ دیکھیں':'Replay drawing'}</Text></Pressable>
   {steps.map((_,i)=>line(i,false))}
  </>}
 </View>;
}
const s=StyleSheet.create({board:{backgroundColor:'white',borderWidth:1,borderColor:theme.line,borderRadius:22,padding:18,gap:17},header:{flexDirection:'row',alignItems:'center',gap:12},eyebrow:{fontSize:10,fontWeight:'800',letterSpacing:1.2,color:theme.primary},title:{fontSize:22,lineHeight:29,fontWeight:'800',color:theme.ink},badge:{width:44,height:44,borderRadius:14,backgroundColor:theme.soft,alignItems:'center',justifyContent:'center'},row:{gap:9,borderRadius:15,padding:13,borderWidth:1,borderColor:theme.line},active:{backgroundColor:'#F1F8F4',borderColor:'#9BC6B6'},number:{width:25,height:25,borderRadius:9,alignItems:'center',justifyContent:'center',backgroundColor:theme.soft},numberText:{fontSize:12,fontWeight:'800',color:theme.primary},label:{fontSize:14,fontWeight:'700',lineHeight:21,color:theme.muted},equation:{fontSize:21,lineHeight:31,fontWeight:'600',color:theme.ink,writingDirection:'ltr',textAlign:'left',flexShrink:1},detail:{fontSize:14,lineHeight:23,color:theme.muted},hint:{fontSize:13,lineHeight:22,color:theme.muted},rtl:{textAlign:'right',writingDirection:'rtl'},read:{alignSelf:'flex-start',minHeight:44,flexDirection:'row',alignItems:'center',gap:7,paddingHorizontal:8},readText:{fontSize:12,color:theme.primary,fontWeight:'700'},control:{padding:11,minHeight:48,borderRadius:14,backgroundColor:theme.soft},controlText:{textAlign:'center',fontSize:14,fontWeight:'700',color:theme.primary}});
