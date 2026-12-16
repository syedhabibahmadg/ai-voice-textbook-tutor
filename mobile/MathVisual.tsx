import React,{useEffect,useState} from 'react';
import {View,Text,StyleSheet} from 'react-native';
import {theme} from './ui';
export type MathVisualSpec=
 |{kind:'fractions';operator:'+'|'−';denominator:number;numerators:number[];labels:string[]}
 |{kind:'division'|'multiplication';groups:number;each:number;total:number}
 |{kind:'balance';coefficient:number;constant:number;rhs:number;remove?:boolean};
/** Every dot or segment represents an exact quantity returned by the solver. */
export default function MathVisual({spec,urdu=false}: {spec:MathVisualSpec;urdu?:boolean}){
 const [progress,setProgress]=useState(0);
 useEffect(()=>{let frame=0,start:number|undefined,disposed=false;const tick=(now:number)=>{if(disposed)return;start??=now;const p=Math.min(1,(now-start)/700);setProgress(p);if(p<1)frame=requestAnimationFrame(tick);};frame=requestAnimationFrame(tick);return()=>{disposed=true;cancelAnimationFrame(frame);};},[spec]);
 const dots=(total:number,offset=0,remove=0,population=total)=><View style={s.dots}>{Array.from({length:total},(_,i)=><View key={i} style={[s.dot,{backgroundColor:i<remove?'#E6A1A1':i+offset<Math.ceil(progress*Math.max(1,population))?theme.primary:'#DAE7E1',opacity:i<remove?.35:1}]}/>)}</View>;
 if(spec.kind==='fractions'){
  const {denominator:d,numerators:n,labels}=spec;
  if(!Number.isInteger(d)||d<1||d>12||n.length!==3||labels.length!==3||n.some(v=>!Number.isInteger(v)||v<0||v>3*d))return null;
  return <View style={s.visual} accessibilityLabel={`Fraction model: ${labels[0]} ${spec.operator} ${labels[1]} equals ${labels[2]}`}>
   <Text style={[s.caption,urdu&&{textAlign:'right',writingDirection:'rtl'}]}>{urdu?'ہر bar ایک پورا حصہ ہے؛ سب کے حصے برابر ہیں۔':'Each bar is one whole, split into equal parts.'}</Text>
   {n.map((value,index)=><View key={index} style={s.fractionRow}><Text style={s.operator}>{index===0?'':index===1?spec.operator:'='}</Text><View style={s.fraction}><Text style={s.fractionText}>{value}</Text><View style={s.fractionLine}/><Text style={s.fractionText}>{d}</Text></View><View style={{flex:1,gap:5}}>{Array.from({length:Math.max(1,Math.ceil(value/d))},(_,whole)=><View key={whole} style={s.bar}>{Array.from({length:d},(_,part)=><View key={part} style={[s.segment,{backgroundColor:whole*d+part<Math.ceil(value*progress)?index===2?'#E4B760':theme.primary:'#F1F5F2'}]}/>)}</View>)}<Text style={s.small}>{labels[index]}</Text></View></View>)}
  </View>;
 }
 if(spec.kind==='division'||spec.kind==='multiplication'){
  const {groups,each,total}=spec;
  if(!Number.isInteger(groups)||groups<1||groups>8||!Number.isInteger(each)||each<0||each>12||total!==groups*each)return null;
  return <View style={s.visual} accessibilityLabel={`${total} objects in ${groups} equal groups of ${each}`}>
   <Text style={[s.caption,urdu&&{textAlign:'right',writingDirection:'rtl'}]}>{spec.kind==='division'?(urdu?`${total} چیزیں ${groups} برابر گروپوں میں بانٹیں۔`:`Share ${total} objects into ${groups} equal groups.`):(urdu?`${groups} گروپ، ہر گروپ میں ${each} چیزیں۔`:`${groups} groups, with ${each} objects in each.`)}</Text>
   <View style={s.groups}>{Array.from({length:groups},(_,i)=><View key={i} style={s.group}>{dots(each,i*each,0,total)}<Text style={s.small}>{each}</Text></View>)}</View>
   <Text style={s.summary}>{spec.kind==='division'?`${total} ÷ ${groups} = ${each}`:`${groups} × ${each} = ${total}`}</Text>
  </View>;
 }
 if(spec.kind!=='balance')return null;
 const {coefficient,constant,rhs,remove}=spec;
 if(!Number.isInteger(coefficient)||coefficient<1||coefficient>6||!Number.isInteger(constant)||constant<0||constant>12||!Number.isInteger(rhs)||rhs<0||rhs>48||remove&&rhs<constant)return null;
 return <View style={s.visual} accessibilityLabel={`Equation balance: ${coefficient} x plus ${constant} equals ${rhs}${remove?`; remove ${constant} from both sides`:''}`}><Text style={[s.caption,urdu&&{textAlign:'right',writingDirection:'rtl'}]}>{remove?(urdu?`دونوں طرف سے ${constant} نکالیں۔ برابری قائم ہے۔`:`Remove ${constant} from both sides. The balance stays equal.`):(urdu?'ایک جیسے x tiles ایک ہی نامعلوم عدد ہیں۔':'Matching x tiles represent the same unknown number.')}</Text><View style={s.balance}><View style={s.pan}><View style={s.tiles}>{Array.from({length:coefficient},(_,i)=><View key={i} style={s.tile}><Text style={s.x}>x</Text></View>)}</View>{dots(constant,0,remove?constant:0)}</View><Text style={s.operator}>=</Text><View style={s.pan}>{dots(rhs,0,remove?constant:0)}</View></View><Text style={s.summary}>{remove?`${coefficient}x = ${rhs-constant}`:`${coefficient}x + ${constant} = ${rhs}`}</Text></View>;
}
const s=StyleSheet.create({visual:{backgroundColor:'#F5F8F6',borderRadius:15,padding:12,gap:12,borderWidth:1,borderColor:theme.line},caption:{fontSize:12,lineHeight:20,color:theme.muted},dots:{flexDirection:'row',flexWrap:'wrap',gap:5,alignItems:'center',justifyContent:'center'},dot:{width:10,height:10,borderRadius:5},groups:{flexDirection:'row',flexWrap:'wrap',gap:8},group:{minWidth:57,maxWidth:'100%',borderWidth:1,borderColor:'#A3C5B6',borderRadius:12,padding:9,gap:8,flexGrow:1},small:{fontSize:12,color:theme.muted,textAlign:'center'},summary:{fontSize:18,lineHeight:27,fontWeight:'700',color:theme.primary,textAlign:'center',writingDirection:'ltr'},fractionRow:{flexDirection:'row',gap:9,alignItems:'center'},operator:{fontSize:21,color:theme.primary,width:17,textAlign:'center'},fraction:{minWidth:23,alignItems:'center',gap:3},fractionText:{fontSize:16,color:theme.ink},fractionLine:{height:1,width:'100%',backgroundColor:theme.ink},bar:{flexDirection:'row',height:24,borderRadius:4,overflow:'hidden',borderWidth:1,borderColor:'#9ABAAA'},segment:{flex:1,borderRightWidth:1,borderColor:'#9ABAAA'},balance:{flexDirection:'row',alignItems:'center',gap:7},pan:{flex:1,gap:10,padding:7,borderBottomWidth:3,borderBottomColor:'#8BB39E',minHeight:73,justifyContent:'center'},tiles:{flexDirection:'row',flexWrap:'wrap',gap:5,justifyContent:'center'},tile:{width:25,height:29,backgroundColor:'#D7E6FC',borderRadius:5,borderWidth:1,borderColor:'#7598C2',alignItems:'center',justifyContent:'center'},x:{fontSize:16,fontWeight:'700',color:'#315E8D'}});
