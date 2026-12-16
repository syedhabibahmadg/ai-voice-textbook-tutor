import React from 'react';
import Svg,{Circle,Path} from 'react-native-svg';
import {theme} from './ui';

export const accent:Record<string,string>={Biology:'#316D46',Chemistry:'#A1463D',English:'#945723',Computer:'#6649A0',Physics:'#285FA2',Math:'#196D65'};
export function SubjectArt({name}:{name:string}){
 const c=accent[name]||theme.primary;
 return <Svg width={50} height={46} viewBox="0 0 52 48" accessible={false}>
  <Circle cx={24} cy={24} r={21} fill="#ffffff" opacity={.52}/>
  {name==='Biology'?<>
   <Path d="M25 36Q5 31 11 11Q31 14 25 36 M27 30Q22 12 43 7Q46 25 27 30" fill="#8DCB84" stroke={c} strokeWidth={1.7}/>
   <Path d="M26 41Q26 30 36 16 M26 38L17 21 M32 22L38 20 M21 28L16 26" stroke={c} strokeWidth={2} strokeLinecap="round" fill="none"/>
  </>:name==='Chemistry'?<>
   <Path d="M20 8H32 M22 8V21L12 36Q10 40 15 40H37Q42 40 40 36L30 21V8" fill="#FFF5EE" stroke={c} strokeWidth={2} strokeLinecap="round"/>
   <Path d="M20 27Q26 24 32 28L38 38H14Z" fill="#F2927B"/>
   <Circle cx={25} cy={32} r={2.1} fill="white"/><Circle cx={37} cy={15} r={2.4} fill={c}/><Circle cx={42} cy={8} r={1.4} fill={c}/>
  </>:name==='Computer'?<>
   <Path d="M9 12Q9 9 12 9H39Q42 9 42 12V33H9Z" fill="#CDC1EF" stroke={c} strokeWidth={2}/>
   <Path d="M6 34H45L41 39H10Z" fill="white" stroke={c} strokeWidth={2}/>
   <Path d="M20 17L15 21L20 25 M31 17L36 21L31 25 M27 15L24 27" stroke={c} strokeWidth={2} strokeLinecap="round" fill="none"/>
  </>:name==='Physics'?<>
   {[0,60,120].map(angle=><Path key={angle} d="M6 24a19 7 0 1 0 38 0a19 7 0 1 0 -38 0" transform={'rotate('+angle+' 25 24)'} stroke={c} strokeWidth={1.65} fill="none"/>)}
   <Circle cx={25} cy={24} r={4} fill={c}/><Circle cx={35} cy={10} r={3} fill="#5D9DED"/>
  </>:name==='Math'?<>
   <Path d="M10 8V38H44 M10 31L19 19L26 26L42 9" fill="none" stroke={c} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"/>
   <Path d="M13 33L19 24L26 31L41 15V35H13Z" fill="#84C6BD"/>
  </>:<>
   <Path d="M7 12Q17 9 25 15Q34 9 43 12V36Q34 33 25 39Q17 33 7 36Z" fill="#FFE2A2" stroke={c} strokeWidth={2}/>
   <Path d="M25 15V38 M12 19L20 21 M12 25L20 27 M31 21L38 19 M31 27L38 25" stroke={c} strokeWidth={1.8} strokeLinecap="round"/>
  </>}
 </Svg>;
}
