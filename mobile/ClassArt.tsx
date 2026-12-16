import React from 'react';
import Svg,{Circle,Path} from 'react-native-svg';
import {Motion} from './Motion';

export function ClassArt({senior}:{senior:boolean}){
 const colors=senior?['#B996E8','#F5B8A6','#A6D9FA']:['#9FDEBF','#F8C687','#E0F5AB'];
 return <Motion effect="float"><Svg width={104} height={95} viewBox="0 0 112 100" accessible={false}>
  <Circle cx={58} cy={50} r={44} fill="#FFFFFF" opacity={.1}/>
  {colors.map((color,i)=>{
   const x=i===1?16:7+i*2,y=65-i*20;
   return <React.Fragment key={i}>
    <Path d={'M'+(x+6)+' '+y+'l62 -8 21 10 -65 10 -20 -6q-6 -3 2 -6'} fill={color}/>
    <Path d={'M'+(x+3)+' '+(y+3)+'l21 8 65 -10v12l-65 10 -21 -8q-5 -6 0 -12'} fill={color}/>
    <Path d={'M'+(x+26)+' '+(y+13)+'l60 -9v7l-60 9z'} fill="#FFF9ED"/>
    <Path d={'M'+(x+3)+' '+(y+3)+'l21 8v12l-21 -8q-5 -6 0 -12'} fill="#112C30" opacity={.26}/>
   </React.Fragment>;
  })}
  <Path d="M72 32l9 -1v16l-5 -4 -4 5z" fill="#EA7153"/>
  <Path d="M22 6v13 M15 13h14 M98 28v10 M93 33h10" stroke="#FFF4C9" strokeWidth={3} strokeLinecap="round"/>
 </Svg></Motion>;
}
