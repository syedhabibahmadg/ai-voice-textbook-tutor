import {Motion,Signal} from './Motion';
import {SubjectArt} from './SubjectArt';
import {theme,Icon} from './ui';
import React,{useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
type Props={language:string;busy:boolean;onTest:(subject:string,grade:number)=>void};
const subjects=['Biology','Chemistry','Physics','English','Math','Computer'];
export default function VoiceTests({language,busy,onTest}:Props){
 const [grade,setGrade]=useState(11),urdu=language==='Urdu';
 const prompts:Record<string,string[]>={
  Biology:['Photosynthesis','Nerve impulses'],Chemistry:['Covalent bonds','Transition metals'],
  Physics:['Newton’s second law','Electric fields'],English:['The End of the Beginning','The Last Lesson'],
  Math:['2x + 3 = 11'],Computer:['Software development','Computer networks']
 };
 return <View style={s.root}>
  <Motion effect="rise" style={s.banner}>
   <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap'}}>
    <Text style={s.tag}>{urdu?'ریکارڈ شدہ سوال':'SAMPLE AUDIO'}</Text><Signal active={busy} color={theme.lime}/>
   </View>
   <Text style={[s.body,urdu&&{textAlign:'right',writingDirection:'rtl'}]}>{urdu?'سوال سننے کے لیے مضمون چنیں۔ استاد کتاب سے جواب ڈھونڈ کر سمجھائے گا۔ مائیک بند رہے گا۔':'Pick a recorded question. Your tutor answers from the book and draws each step. Your mic stays off.'}</Text>
  </Motion>
  <View style={s.row}>{[11,12].map(value=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:grade===value,disabled:busy}} accessibilityLabel={`Test class ${value}`} disabled={busy} onPress={()=>setGrade(value)} style={[s.grade,grade===value&&s.selected]}><Text style={s.title}>Class {value}</Text></Pressable>)}</View>
  {subjects.map((subject,i)=>{
   const topic=prompts[subject][grade-11],disabled=busy||!topic;
   return <Motion key={subject+grade} effect="rise" delay={i*32}>
    <Pressable accessibilityRole="button" accessibilityState={{disabled}} accessibilityLabel={'Test '+subject+' voice'} disabled={disabled} onPress={()=>onTest(subject,grade)} style={({pressed})=>[s.card,disabled&&{opacity:.52},pressed&&{transform:[{scale:.98}]}]}>
     <SubjectArt name={subject}/>
     <View style={{flex:1,gap:3}}><Text style={s.title}>{subject}</Text><Text style={s.hint}>{topic||(urdu?'اس کلاس کے لیے دستیاب نہیں':'Unavailable for this class')}</Text></View>
     {!!topic&&<View style={s.play}><Icon name="play" size={17} color={theme.primary}/></View>}
    </Pressable>
   </Motion>;
  })}
 </View>;
}
const s=StyleSheet.create({
 root:{gap:12},banner:{backgroundColor:theme.ink,padding:20,borderRadius:22,gap:8},
 tag:{fontSize:11,fontWeight:'800',letterSpacing:1.2,color:theme.lime},body:{color:'white',fontSize:16,lineHeight:24},
 hint:{color:theme.muted,fontSize:14,lineHeight:21},row:{flexDirection:'row',gap:8,backgroundColor:'#E6ECEA',padding:5,borderRadius:16},
 grade:{flex:1,padding:13,borderRadius:13,alignItems:'center'},selected:{backgroundColor:'white'},
 card:{padding:14,borderRadius:19,backgroundColor:'white',borderWidth:1,borderColor:theme.line,flexDirection:'row',gap:13,alignItems:'center'},
 title:{fontSize:16,fontWeight:'700',color:theme.ink},play:{width:38,height:38,borderRadius:19,alignItems:'center',justifyContent:'center',backgroundColor:theme.soft}
});
