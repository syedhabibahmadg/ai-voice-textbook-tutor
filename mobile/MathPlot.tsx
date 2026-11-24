import React,{useEffect,useState} from 'react';
import {Text,View,StyleSheet} from 'react-native';
import Svg,{Path,Circle,Text as SvgText} from 'react-native-svg';
export type Graph={points:Array<{x:number;y:number}>;xMin:number;xMax:number;yMin:number;yMax:number;roots:number[];equation:string};
export default function MathPlot({graph,session,language='English'}:{graph:Graph;session:number;language?:string}){
 const [width,setWidth]=useState(300),[progress,setProgress]=useState(0);
 useEffect(()=>{let frame=0,start=0;setProgress(0);const tick=(now:number)=>{if(!start)start=now;const value=Math.min(1,(now-start)/1600);setProgress(value);if(value<1)frame=requestAnimationFrame(tick);};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);},[graph,session]);
 const h=270,pad=35,range=graph.yMax-graph.yMin||2,lo=graph.yMin-range*.1,hi=graph.yMax+range*.1;
 const x=(v:number)=>pad+(v-graph.xMin)/(graph.xMax-graph.xMin)*(width-2*pad),y=(v:number)=>h-pad-(v-lo)/(hi-lo)*(h-2*pad);
 const points=graph.points.slice(0,Math.max(1,Math.ceil(graph.points.length*progress)));
 const d=points.map((p,i)=>`${i?'L':'M'}${x(p.x)},${y(p.y)}`).join(' ');
 return <View style={s.card} onLayout={e=>setWidth(Math.max(180,e.nativeEvent.layout.width-24))}>
  <Text style={s.title}>{graph.equation}</Text>
  <Svg width={width} height={h} accessibilityLabel="Computed function graph">
   {[0,.25,.5,.75,1].map(t=><Path key={t} d={`M${pad+t*(width-2*pad)} ${pad}V${h-pad} M${pad} ${pad+t*(h-2*pad)}H${width-pad}`} stroke="#e1eaf0" fill="none"/>)}
   <Path d={`M${pad} ${y(0)}H${width-pad} M${x(0)} ${pad}V${h-pad}`} stroke="#658198" fill="none"/>
   <Path d={d} stroke="#268c91" strokeWidth={3} fill="none"/>
   {progress===1&&graph.roots.filter(r=>r>=graph.xMin&&r<=graph.xMax).map((r,i)=><Circle key={i} cx={x(r)} cy={y(0)} r={4} fill="#d09232"/>)}
   <SvgText x={pad} y={h-8} fontSize={11} fill="#536d80">{graph.xMin.toFixed(1)}</SvgText>
   <SvgText x={width-pad} y={h-8} fontSize={11} fill="#536d80" textAnchor="end">{graph.xMax.toFixed(1)} x</SvgText>
   <SvgText x={5} y={pad} fontSize={10} fill="#536d80">{hi.toPrecision(3)}</SvgText>
   <SvgText x={5} y={h-pad} fontSize={10} fill="#536d80">{lo.toPrecision(3)}</SvgText>
  </Svg>
  <Text style={s.caption}>{language==='Urdu'?'81 حساب کیے ہوئے points · نقطے = real roots':language==='Roman Urdu'?'81 hisaab kiye hue points · nuqte = real roots':'81 calculated points · dots = real roots'}</Text>
 </View>;
}
const s=StyleSheet.create({card:{padding:12,borderRadius:18,backgroundColor:'#fffefa',gap:10,borderWidth:1,borderColor:'#cbdfe3'},title:{color:'#195a88',fontSize:20,fontWeight:'700'},caption:{color:'#536d67',fontSize:12}});
