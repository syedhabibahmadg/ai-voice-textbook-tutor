import React,{useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
type Props={language:string;busy:boolean;onTest:(subject:string,grade:number)=>void};
const subjects=['Biology','Chemistry','Physics','English','Math','Computer'];
export default function VoiceTests({language,busy,onTest}:Props){
 const [grade,setGrade]=useState(11),urdu=language==='Urdu';
 return <View style={s.root}>
  <Text style={s.body}>{urdu?'ایک subject چنیں۔ پہلے ریکارڈ کیا ہوا سوال سنیں، پھر اسی کتاب سے اصل جواب، خاکہ اور آواز میں وضاحت آئے گی۔':'Choose a subject. Hear a recorded question, then get a live textbook answer, drawing and spoken explanation.'}</Text>
  <Text style={s.hint}>{urdu?'اس ٹیسٹ میں مائیک استعمال نہیں ہوتا۔ جواب محفوظ یا پہلے سے لکھا ہوا نہیں ہے۔':'This test uses sample audio without opening the microphone. Answers are generated live.'}</Text>
  <View style={s.row}>{[11,12].map(value=><Pressable key={value} accessibilityRole="button" accessibilityLabel={`Test class ${value}`} disabled={busy} onPress={()=>setGrade(value)} style={[s.grade,grade===value&&s.selected]}><Text style={s.title}>Class {value}</Text></Pressable>)}</View>
  {subjects.map(subject=><Pressable key={subject} accessibilityRole="button" accessibilityLabel={`Test ${subject} voice`} disabled={busy||(grade===12&&subject==='Math')} onPress={()=>onTest(subject,grade)} style={[s.card,(busy||(grade===12&&subject==='Math'))&&{opacity:.45}]}><View style={{flex:1}}><Text style={s.title}>{subject}</Text><Text style={s.hint}>{grade===12&&subject==='Math'?(urdu?'Class 12 کی Math book شامل نہیں':'Class 12 Math book is not installed'):(urdu?'سوال → کتاب سے جواب → خاکہ → آواز':'Question → textbook answer → drawing → voice')}</Text></View><Text style={s.play}>▶</Text></Pressable>)}
 </View>;
}
const s=StyleSheet.create({root:{gap:14},body:{color:'#204c3c',fontSize:17,lineHeight:26},hint:{color:'#536d67',fontSize:13,lineHeight:21},row:{flexDirection:'row',gap:12},grade:{flex:1,padding:14,borderRadius:14,backgroundColor:'#fff'},selected:{backgroundColor:'#d8efa5'},card:{padding:18,borderRadius:18,backgroundColor:'#fff',borderWidth:1,borderColor:'#cfdfdc',flexDirection:'row',gap:12,alignItems:'center'},title:{fontSize:18,fontWeight:'700',color:'#19584a'},play:{fontSize:24,color:'#208e76'}});
