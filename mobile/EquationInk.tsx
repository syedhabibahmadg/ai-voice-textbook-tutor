import React,{useMemo,useState} from 'react';
import {View} from 'react-native';
import Svg,{Circle,Path,Text as SvgText} from 'react-native-svg';

// Each pair gives an actual point on the nib's route. Spaces lift the pen.
const glyphs:Record<string,string>={
 '0':'412213161829495867645241',
 '1':'133139 1959',
 '2':'132141526354351969',
 '3':'12214152634435546567492817',
 '4':'511666 5159',
 '5':'61211434446567492817',
 '6':'51412214172848586755342415',
 '7':'11614329',
 '8':'312113244565675849291817254463524131',
 '9':'554623141222415264674829',
 'x':'1369 6319',
 'y':'133758 6319',
 'r':'1419 162544','e':'155544332415172948','s':'542414253646573919','i':'3439 3131','u':'141729495459',
 'a':'55342315172848565559',
 'b':'1119 1514244456684919',
 'c':'54342415172849',
 'f':'6122131949 0434',
 'D':'1119 11315263674919',
 'd':'6169 6343241517284957',
 '+':'1565 3238',
 '-':'1565',
 '−':'1565',
 '=':'1464 1767',
 '×':'1368 6318',
 '*':'1368 6318',
 '÷':'1565 3232 3838',
 '/':'6119',
 '(':'513214172949',
 ')':'214254574929',
 '^':'133153',
 '²':'12213142241444',
 '³':'11314222344314',
 '₁':'162629 1939',
 '₂':'16253637281949',
 '√':'1525386161',
 '±':'1464 3137 1969',
 '≈':'14245364 17275667',
 '%':'6119 2112143321 5748496957',
 '<':'511559',
 '>':'115519',
 '≠':'1464 1767 5219',
 '.':'3939',
 ',':'3829',
 ':':'3333 3838',
 ';':'3333 3829'
};
type Pt=[number,number];
type Stroke={pts:Pt[];len:number;start:number};
function layout(formula:string,cols:number){
 const strokes:Stroke[]=[],other:{char:string;x:number;y:number;at:number}[]=[];
 let row=0,col=0,total=0;
 const next=()=>{row++;col=0;};
 for(const token of formula.split(/(\n| +)/)){
  if(token==='\n'){next();continue;}
  if(token.trim()&&col&&col+token.length>cols&&token.length<=cols)next();
  for(const char of token){
   if(char===' '){if(col)col+=.65;continue;}
   if(col+1>cols)next();
   const x=col*9+3,y=row*19+12;
   const glyph=glyphs[char];
   if(glyph)for(const path of glyph.split(' ')){
    const pts:Pt[]=[];let len=0;
    for(let k=0;k<path.length;k+=2){
     const dx=Number(path[k]),dy=Number(path[k+1]);
     let p:Pt=[x+dx+(9-dy)*.09,y+dy*1.32];
     if(pts.length){
      const prev=pts[pts.length-1];
      if(p[0]===prev[0]&&p[1]===prev[1])p=[p[0]+.28,p[1]];
      len+=Math.hypot(p[0]-prev[0],p[1]-prev[1]);
     }
     pts.push(p);
    }
    strokes.push({pts,len,start:total});total+=len;
   }else{other.push({char,x,y,at:total});total+=14;}
   col++;
  }
 }
 return {strokes,other,total,height:(row+1)*19+16};
}
export function penTime(text:string){
 return Math.min(9200,650+text.replace(/\s/g,'').length*130);
}
export default function EquationInk({formula,progress}:{formula:string;progress:number}){
 const [width,setWidth]=useState(260);
 const cols=Math.max(11,Math.floor((width-14)/14));
 const scene=useMemo(()=>layout(formula,cols),[formula,cols]);
 const limit=scene.total*progress;
 let ink='',tip:Pt|undefined;
 for(const {pts,start,len} of scene.strokes){
  if(start>=limit)break;
  let remaining=limit-start;
  ink+='M'+pts[0].join(',');
  for(let i=1;i<pts.length;i++){
   const [ax,ay]=pts[i-1],[bx,by]=pts[i],dist=Math.hypot(bx-ax,by-ay);
   const t=Math.min(1,remaining/dist);
   tip=[ax+(bx-ax)*t,ay+(by-ay)*t];
   ink+='L'+tip.join(',');remaining-=dist;
   if(remaining<=0)break;
  }
  if(start+len>=limit)break;
 }
 const w=cols*9+18,h=scene.height;
 return <View accessibilityLabel="Live equation drawing" onLayout={e=>setWidth(Math.max(135,Math.floor(e.nativeEvent.layout.width)))} style={{backgroundColor:'#F6FAF5',borderRadius:12,overflow:'hidden'}}>
  <Svg width="100%" height={Math.ceil(h*width/w)} viewBox={'0 0 '+w+' '+h}>
   {Array.from({length:(h-16)/19},(_,i)=><Path key={i} d={'M0 '+(25+i*19)+'H'+w} stroke="#CDE3D7" strokeWidth={.5}/>)}
   {!!ink&&<Path d={ink} stroke="#184F71" strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.43} fill="none"/>}
   {scene.other.filter(o=>o.at<limit).map(o=><SvgText key={o.at} x={o.x} y={o.y+12} fill="#184F71" fontSize={13}>{o.char}</SvgText>)}
   {tip&&progress<1&&<><Circle cx={tip[0]} cy={tip[1]} r={3} fill="#65C7A9" opacity={.34}/>
    <Path d={'M'+tip.join(',')+'l3 -7 4 3z'} fill="#D5A367"/>
    <Path d={'M'+(tip[0]+5)+','+(tip[1]-5.5)+'l9 -12'} stroke="#147464" strokeWidth={4.8} strokeLinecap="round"/>
    <Circle cx={tip[0]} cy={tip[1]} r={1} fill="#173A36"/></>}
  </Svg>
 </View>;
}
