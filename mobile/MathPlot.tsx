import {theme} from './ui';
import React,{useEffect,useState} from 'react';
import {Text,View,StyleSheet,Pressable} from 'react-native';
import Svg,{Path,Circle,Text as SvgText} from 'react-native-svg';
export type Graph={points:Array<{x:number;y:number}>;xMin:number;xMax:number;yMin:number;yMax:number;roots:number[];equation:string};
export default function MathPlot({graph,session,language='English'}:{graph:Graph;session:number;language?:string}){
 const [width,setWidth]=useState(300),[progress,setProgress]=useState(0);
 const [cursor,setCursor]=useState<number|null>(null);
 const selected=cursor===null?null:graph.points[cursor];
 const ur=language==='Urdu';
 const fmt=(n:number)=>Number(n.toPrecision(5)).toString();
 useEffect(()=>{setCursor(null);let frame=0,start=0;setProgress(0);const tick=(now:number)=>{if(!start)start=now;const value=Math.min(1,(now-start)/1600);setProgress(value);if(value<1)frame=requestAnimationFrame(tick);};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);},[graph,session]);
 const h=270,pad=35,range=graph.yMax-graph.yMin||2,lo=graph.yMin-range*.1,hi=graph.yMax+range*.1;
 const x=(v:number)=>pad+(v-graph.xMin)/(graph.xMax-graph.xMin)*(width-2*pad),y=(v:number)=>h-pad-(v-lo)/(hi-lo)*(h-2*pad);
 const points=graph.points.slice(0,Math.max(1,Math.ceil(graph.points.length*progress)));
 const d=points.map((p,i)=>`${i?'L':'M'}${x(p.x)},${y(p.y)}`).join(' ');
 return <View style={s.card} onLayout={e=>setWidth(Math.max(180,e.nativeEvent.layout.width-38))}>
  <Text style={s.eyebrow}>{ur?'گراف پر قدر تلاش کریں':'EXPLORE THE GRAPH'}</Text>
  <Text style={s.title}>{graph.equation}</Text>
  <Svg width={width} height={h} accessibilityLabel="Computed function graph">
   {[0,.25,.5,.75,1].map(t=><Path key={t} d={`M${pad+t*(width-2*pad)} ${pad}V${h-pad} M${pad} ${pad+t*(h-2*pad)}H${width-pad}`} stroke="#e1eaf0" fill="none"/>)}
   <Path d={`M${pad} ${y(0)}H${width-pad} M${x(0)} ${pad}V${h-pad}`} stroke="#658198" fill="none"/>
   <Path d={d} stroke="#268c91" strokeWidth={3} fill="none"/>
   {progress===1&&graph.roots.filter(r=>r>=graph.xMin&&r<=graph.xMax).map((r,i)=><Circle key={i} cx={x(r)} cy={y(0)} r={4} fill="#d09232"/>)}
   {selected&&<Path d={'M'+x(selected.x)+' '+y(0)+'V'+y(selected.y)+'H'+x(0)} stroke={theme.primary} strokeDasharray="4 4" fill="none"/>}
   {selected&&<Circle cx={x(selected.x)} cy={y(selected.y)} r={6} fill={theme.ink} stroke="white" strokeWidth={2}/>}
   <SvgText x={pad} y={h-8} fontSize={11} fill="#536d80">{graph.xMin.toFixed(1)}</SvgText>
   <SvgText x={width-pad} y={h-8} fontSize={11} fill="#536d80" textAnchor="end">{graph.xMax.toFixed(1)} x</SvgText>
   <SvgText x={5} y={pad} fontSize={10} fill="#536d80">{hi.toPrecision(3)}</SvgText>
   <SvgText x={5} y={h-pad} fontSize={10} fill="#536d80">{lo.toPrecision(3)}</SvgText>
  </Svg>
  <View style={s.toolbar}>
   <Pressable accessibilityRole="button" accessibilityLabel="Previous graph point" disabled={cursor===0} style={[s.key,cursor===0&&{opacity:.4}]} onPress={()=>setCursor(Math.max(0,(cursor??Math.floor(graph.points.length/2))-1))}><Text style={s.title}>−</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="Center graph point" onPress={()=>setCursor(Math.floor(graph.points.length/2))} style={s.coordinates}><Text accessibilityLiveRegion="polite" style={s.point}>{selected?'x = '+fmt(selected.x)+'   y = '+fmt(selected.y):ur?'نقطہ چنیں':'Trace a point'}</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="Next graph point" disabled={cursor===graph.points.length-1} style={[s.key,cursor===graph.points.length-1&&{opacity:.4}]} onPress={()=>setCursor(Math.min(graph.points.length-1,(cursor??Math.floor(graph.points.length/2))+1))}><Text style={s.title}>+</Text></Pressable>
  </View>
  <Text style={s.caption}>{graph.roots.length?(ur?'نارنجی نقطوں پر y = 0 ہے۔':'Orange dots mark where y = 0.'):(ur?'کوئی حقیقی جڑ نہیں۔':'The curve does not touch the x-axis.')}</Text>
 </View>;
}
const s=StyleSheet.create({
 toolbar:{flexDirection:'row',gap:6,alignItems:'center'},
 key:{backgroundColor:theme.soft,borderRadius:14,width:46,height:46,alignItems:'center',justifyContent:'center'},
 coordinates:{flex:1,minHeight:46,justifyContent:'center'},
 point:{color:theme.ink,fontSize:15,textAlign:'center',fontWeight:'700'},
 eyebrow:{fontSize:11,fontWeight:'800',letterSpacing:1,color:theme.primary},
 card:{padding:18,borderRadius:22,backgroundColor:'white',gap:10,borderWidth:1,borderColor:theme.line},title:{color:'#195a88',fontSize:20,fontWeight:'700'},caption:{color:'#536d67',fontSize:12}});
