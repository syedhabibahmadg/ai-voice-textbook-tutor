import React,{createContext,useContext,useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,Animated,Easing,Platform,StyleProp,View,ViewStyle} from 'react-native';

const MotionEnabled=createContext(false);
const native=Platform?.OS!=='web';
export function MotionProvider({children}:{children:React.ReactNode}){
 const [enabled,setEnabled]=useState(false);
 useEffect(()=>{
  if(!AccessibilityInfo?.isReduceMotionEnabled)return;
  let active=true;
  const update=(reduced:boolean)=>{if(active)setEnabled(!reduced);};
  const sub=AccessibilityInfo.addEventListener('reduceMotionChanged',update);
  AccessibilityInfo.isReduceMotionEnabled().then(update).catch(()=>{});
  return()=>{active=false;sub?.remove();};
 },[]);
 return <MotionEnabled.Provider value={enabled}>{children}</MotionEnabled.Provider>;
}

type Props={children:React.ReactNode;style?:StyleProp<ViewStyle>;delay?:number;token?:string|number;effect?:'enter'|'rise'|'pop'|'float'|'pulse'};
export function Motion(props:Props){
 const enabled=useContext(MotionEnabled);
 // Keep the component tree mounted when accessibility preferences change.
 if(Platform?.OS==='web')return <BrowserMotion {...props} enabled={enabled}/>;
 return Animated?.Value?<MotionView {...props} enabled={enabled}/>:<View style={props.style}>{props.children}</View>;
}
// React Native Web exposes the underlying view. Animate compositor properties
// directly so a motion never triggers React renders or resets a lesson.
function BrowserMotion({children,style,token,enabled,effect='enter',delay=0}:Props&{enabled:boolean}){
 const ref=useRef<View>(null);
 useEffect(()=>{
  const view=ref.current as unknown as {animate?:(frames:object[],opts:object)=>{cancel():void}};
  if(!enabled||!view?.animate)return;
  const loop=effect==='float'||effect==='pulse';
  const from=effect==='float'?'translateY(3px)':effect==='pulse'?'scale(.97)':effect==='pop'?'scale(.91)':effect==='rise'?'translateY(17px)':'translateY(10px)';
  const to=effect==='float'?'translateY(-5px)':effect==='pulse'?'scale(1.07)':'none';
  const anim=view.animate([{transform:from,opacity:loop?1:0.2},{transform:to,opacity:1}],{
   duration:effect==='float'?2250:effect==='pulse'?940:effect==='pop'?200:290,delay,iterations:loop?Infinity:1,
   direction:loop?'alternate':'normal',easing:loop?'ease-in-out':'ease-out',fill:'backwards'
  });
  return()=>anim.cancel();
 },[enabled,delay,effect,token]);
 return <View ref={ref} style={style}>{children}</View>;
}
function MotionView({children,enabled,style,delay=0,token,effect='enter'}:Props&{enabled:boolean}){
 const value=useRef(new Animated.Value(1)).current;
 const loop=effect==='float'||effect==='pulse';
 useEffect(()=>{
  if(!enabled){value.setValue(1);return;}
  value.setValue(0);
  const duration=effect==='float'?2250:effect==='pulse'?940:effect==='pop'?200:290;
  const tween=(toValue:number)=>Animated.timing(value,{toValue,duration,easing:loop?Easing.inOut(Easing.sin):Easing.out(Easing.cubic),useNativeDriver:native,isInteraction:false});
  const anim=loop?Animated.loop(Animated.sequence([tween(1),tween(0)])):Animated.sequence([Animated.delay(delay),tween(1)]);
  anim.start();
  return()=>anim.stop();
 },[enabled,value,delay,effect,token,loop]);
 const map=(start:number,end:number)=>value.interpolate({inputRange:[0,1],outputRange:[start,end]});
 const transform=effect==='float'?[{translateY:map(3,-4)}]:effect==='pulse'?[{scale:map(.96,1.07)}]:effect==='pop'?[{scale:map(.9,1)}]:[{translateY:map(effect==='rise'?17:9,0)}];
 return <Animated.View style={[style,enabled&&{transform,opacity:loop?1:map(effect==='enter'?0.5:0,1)}]}>{children}</Animated.View>;
}

export function Signal({active,color='#B5EFCF',level}:{active:boolean;color?:string;level?:number}){
 const motion=useContext(MotionEnabled);
 if(Platform?.OS==='web')return <View accessible={false} style={{height:40,flexDirection:'row',alignItems:'center',gap:4}}>
  {[12,18,28,34,22,38,23,32,26,18,12].map((height,i)=>
   <View key={i} style={[{width:4,borderRadius:6,height:active?height:5,backgroundColor:color},active&&motion&&({
    animationKeyframes:{from:{transform:[{scaleY:.22}]},to:{transform:[{scaleY:1}]}},
    animationDuration:'520ms',animationDirection:'alternate',animationDelay:(-120*i)+'ms',animationTimingFunction:'ease-in-out',animationIterationCount:'infinite'
   } as ViewStyle)]}/>)}
 </View>;
 if(!Animated?.Value)return <View/>;
 return <Meter active={active} color={color} motion={motion} level={level}/>;
}
function Meter({active,color,motion,level}:{active:boolean;color:string;motion:boolean;level?:number}){
 const beat=useRef(new Animated.Value(0)).current;
 useEffect(()=>{
  if(!active||!motion){beat.setValue(0);return;}
  const loop=Animated.loop(Animated.timing(beat,{toValue:1,duration:1250,easing:Easing.linear,isInteraction:false,useNativeDriver:native}));
  loop.start();return()=>loop.stop();
 },[active,motion,beat]);
 const amplitude=typeof level==='number'?Math.max(.2,Math.min(1,(level+64)/48)):1;
 return <View accessible={false} style={{height:40,flexDirection:'row',gap:4,alignItems:'center',justifyContent:'center'}}>
  {[12,18,28,34,22,38,23,32,26,18,12].map((h,i)=>{
   const scaleY=beat.interpolate({inputRange:[0,.25,.5,.75,1],outputRange:[0,1,2,3,4].map(k=>.28+.72*Math.abs(Math.cos(i*.85+k*Math.PI/4)))});
   return <Animated.View key={i} style={{width:4,borderRadius:6,backgroundColor:color,height:active?h*(motion?amplitude:1):5,transform:[{scaleY:motion&&active?scaleY:1}]}}/>;
  })}
 </View>;
}
