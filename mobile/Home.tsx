import {Motion} from './Motion';
import {SubjectArt,accent} from './SubjectArt';
import React,{useEffect,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import Svg,{Circle,Path} from 'react-native-svg';
import {Icon,theme,subjectColors} from './ui';
import {requestServer} from './server';

type Props={
 ready:boolean; base:string; busy:boolean; error:string; language:string;
 grade:number; onGrade:(grade:number)=>void;
 onStart:()=>void; onSettings:()=>void; onTests:()=>void;
 onSubject:(name:string,grade:number)=>void;
};

function BookArt({size}:{size:number}){
 return <Svg width={size} height={size*.83} viewBox="0 0 300 249" accessible={false}>
    <Circle cx={150} cy={125} r={113} fill="#204841"/>
    <Circle cx={150} cy={125} r={94} fill="#28564d"/>
    <Path d="M40 113 Q95 107 150 139 Q204 107 260 113 L270 199 Q206 188 150 216 Q94 188 30 199 Z" fill="#68C5A9"/>
    <Path d="M48 101 Q107 99 150 133 L150 205 Q110 179 41 181 Z" fill="#F2F9DF"/>
    <Path d="M252 101 Q193 99 150 133 L150 205 Q190 179 259 181 Z" fill="#DDF3AA"/>
    <Path d="M68 124 Q104 126 130 143 M65 142 Q100 144 128 160 M230 124 Q196 126 170 143 M233 142 Q200 144 172 160" fill="none" stroke="#71AC8F" strokeWidth={5} strokeLinecap="round"/>
    {[18,42,27,68,40,22,46,20,12].map((h,i)=><Path key={i} d={'M'+(94+i*14)+' '+(71-h/2)+'v'+h} stroke={i===3?'#DDF3AA':'#72DABB'} strokeLinecap="round" strokeWidth={7}/>)}
    <Path d="M60 44v20 M50 54h20 M245 72v12 M239 78h12 M207 219v14 M200 226h14" stroke="#DDF3AA" strokeLinecap="round" strokeWidth={4}/>
   </Svg>;
}

export default function Home({ready,base,busy,error,language,grade,onGrade,onStart,onSettings,onTests,onSubject}:Props){
 const {width,fontScale}=useWindowDimensions();
 const compact=width<365||fontScale>1.2;
 const [search,setSearch]=useState(''),[reload,setReload]=useState(0);
 const [library,setLibrary]=useState<{key:string;names:string[];failed:boolean}>();
 const key=base+'|'+grade+'|'+reload;
 useEffect(()=>{
  if(!ready||!base)return;
  const abort=new AbortController();
  requestServer(base,'/api/v1/subjects?grade='+grade,undefined,abort.signal).then(value=>{
   if(!Array.isArray(value)||!value.every(n=>typeof n==='string'))throw Error();
   if(!abort.signal.aborted)setLibrary({key,names:value,failed:false});
  }).catch(()=>{if(!abort.signal.aborted)setLibrary({key,names:[],failed:true});});
  return ()=>abort.abort();
 },[ready,base,grade,key]);
 const current=library?.key===key?library:undefined;
 const connected=!!base&&!!current&&!current.failed;
 const loading=!ready||!!base&&!current;
 const names=current?.names||[];
 const matches=names.filter(n=>n.toLowerCase().includes(search.trim().toLowerCase()));
 const unavailable=!!base&&!!current?.failed;
 return <View style={s.page}>
  <View style={s.row}>
   <View style={s.logo}><Icon name="book" size={25} color={theme.lime}/></View>
   <View style={{flex:1,gap:3}}>
    <Text style={s.brand}>Tutor Studio</Text>
    <View style={[s.row,{gap:6,justifyContent:'flex-start'}]}><View style={[s.dot,{backgroundColor:connected?'#268864':'#BE872E'}]}/>
     <Text style={s.status}>{loading?'Checking library':connected?'Connected · '+language:unavailable?'Server offline':'Connect your library'}</Text>
    </View>
   </View>
   <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={onSettings} style={({pressed})=>[s.settings,pressed&&s.pressed]}><Icon name="settings" size={23}/></Pressable>
  </View>
  <View style={[s.hero,compact&&{padding:16}]}>
   <View style={s.row}>
    <View style={{flex:1,gap:9}}>
     <Text style={s.kicker}>VOICE TUTOR</Text>
     <Text style={[s.title,compact&&{fontSize:25,lineHeight:30},width>=660&&{fontSize:40,lineHeight:46}]}>Ask your{'\n'}textbook.</Text>
    </View>
    {fontScale<1.6&&<Motion effect="float"><BookArt size={width>=660?176:compact?99:128}/></Motion>}
   </View>
   <View style={[s.row,{flexWrap:'wrap',gap:9,alignItems:'stretch'}]}>
    <Pressable accessibilityRole="button" accessibilityLabel="Start learning" disabled={!ready} onPress={onStart} style={({pressed})=>[s.primary,pressed&&s.pressed]}>
     <Text style={[s.primaryLabel,compact&&{fontSize:14}]}>Start learning</Text>{!compact&&<Icon name="arrow" size={18}/>}
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Voice tests" disabled={!ready} onPress={onTests} style={({pressed})=>[s.secondary,pressed&&s.pressed]}>
     <Icon name="mic" size={18} color="white"/><Text style={s.secondaryLabel}>Voice tests</Text>
    </Pressable>
   </View>
  </View>
  <View style={{gap:13}}>
   <View style={s.row}>
    <Text style={s.section}>Your bookshelf</Text>
    {connected&&<Text style={s.count}>{names.length} subjects</Text>}
   </View>
   <View accessibilityRole="tablist" style={s.segment}>
    {[11,12].map(level=><Pressable key={level} accessibilityRole="tab" accessibilityLabel={'Class '+level} accessibilityState={{selected:grade===level}} disabled={busy} onPress={()=>{setSearch('');onGrade(level);}} style={[s.grade,grade===level&&s.selected]}>
     <Text style={[s.gradeText,grade===level&&{color:'white'}]}>Class {level}</Text>
    </Pressable>)}
   </View>
   {connected&&<View style={s.search}>
    <Icon name="search" color={theme.muted} size={20}/>
    <TextInput accessibilityLabel="Search subjects" value={search} placeholder="Find a subject" autoCorrect={false} placeholderTextColor={theme.muted} onChangeText={setSearch} style={s.input}/>
    {!!search&&<Pressable accessibilityLabel="Clear search" accessibilityRole="button" onPress={()=>setSearch('')} style={s.clear}><Text style={s.link}>Clear</Text></Pressable>}
   </View>}
   {(loading||busy)&&<ActivityIndicator color={theme.primary} accessibilityLabel="Loading library"/>}
   {connected&&<View style={s.grid}>
    {matches.map((name,index)=><Motion effect="rise" delay={index*40} key={grade+name} style={{width:fontScale>1.45?'100%':width>=680?'31.9%':'48.3%'}}><Pressable accessibilityRole="button" accessibilityLabel={'Study '+name} disabled={busy}
     style={({pressed})=>[s.subject,{backgroundColor:subjectColors[name]||theme.soft},pressed&&s.pressed]} onPress={()=>onSubject(name,grade)}>
     <View style={s.row}><SubjectArt name={name}/><Icon name="arrow" color={accent[name]} size={17}/></View>
     <Text style={s.subjectName}>{name}</Text>
    </Pressable></Motion>)}
   </View>}
   {!loading&&(!connected||!matches.length||!!error)&&<View style={s.note}>
    <Text style={s.subjectName}>{error||(!base?'Connect your laptop':unavailable?'Library unavailable':search?'No matching subjects':'No books for this class')}</Text>
    {!connected&&<Text style={s.body}>Start the server on your laptop and save its address in Settings.</Text>}
    <View style={[s.row,{flexWrap:'wrap'}]}>
     {!connected&&<Pressable accessibilityRole="button" onPress={onSettings} style={s.clear}><Text style={s.link}>Connection settings</Text></Pressable>}
     {base&&<Pressable accessibilityRole="button" onPress={()=>{setSearch('');onGrade(grade);setReload(n=>n+1);}} style={s.clear}><Text style={s.link}>{search?'Show all subjects':'Refresh library'}</Text></Pressable>}
    </View>
   </View>}
  </View>
 </View>;
}

const s=StyleSheet.create({
 page:{width:'100%',maxWidth:850,alignSelf:'center',gap:21},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:11},
 logo:{backgroundColor:theme.ink,width:46,height:46,borderRadius:15,alignItems:'center',justifyContent:'center'},
 brand:{fontSize:21,fontWeight:'800',letterSpacing:-.5,color:theme.ink},status:{fontSize:12,color:'#506862',flexShrink:1},dot:{width:7,height:7,borderRadius:4},
 settings:{height:46,width:46,borderRadius:16,backgroundColor:'white',alignItems:'center',justifyContent:'center',borderColor:theme.line,borderWidth:1},
 hero:{padding:20,borderRadius:25,backgroundColor:theme.ink,gap:17},kicker:{fontWeight:'800',fontSize:11,letterSpacing:1.6,color:theme.lime},
 title:{fontSize:31,lineHeight:35,letterSpacing:-.9,fontWeight:'800',color:'white'},
 primary:{flexGrow:1.25,flexBasis:132,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,backgroundColor:theme.lime,borderRadius:15,minHeight:52,paddingHorizontal:9,paddingVertical:12},
 primaryLabel:{fontSize:15,fontWeight:'800',color:theme.ink,flexShrink:1,textAlign:'center'},
 secondary:{flexGrow:1,flexBasis:114,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,borderRadius:15,minHeight:52,paddingHorizontal:9,paddingVertical:12,backgroundColor:'#2A544D',borderColor:'#467067',borderWidth:1},
 secondaryLabel:{fontSize:14,fontWeight:'700',color:'white',flexShrink:1,textAlign:'center'},pressed:{opacity:.8,transform:[{scale:.97}]},
 section:{flex:1,fontSize:22,fontWeight:'800',color:theme.ink,letterSpacing:-.6},count:{fontWeight:'600',fontSize:13,color:theme.primary},
 segment:{flexDirection:'row',padding:5,borderRadius:17,backgroundColor:'#E4EDE9',gap:5},
 grade:{flex:1,minHeight:44,borderRadius:13,alignItems:'center',justifyContent:'center'},selected:{backgroundColor:theme.primary},gradeText:{fontSize:15,fontWeight:'700',color:theme.ink},
 search:{flexDirection:'row',gap:10,alignItems:'center',backgroundColor:'white',borderRadius:16,borderColor:theme.line,borderWidth:1,paddingHorizontal:14},
 input:{flex:1,minHeight:48,fontSize:15,color:theme.ink},clear:{minHeight:44,alignItems:'center',justifyContent:'center'},link:{fontSize:14,color:theme.primary,fontWeight:'700'},
 grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:11},
 subject:{padding:15,borderRadius:20,minHeight:107,gap:10},subjectName:{fontSize:17,color:theme.ink,fontWeight:'700',letterSpacing:-.3},
 note:{backgroundColor:'white',borderRadius:18,borderColor:theme.line,borderWidth:1,padding:18,gap:8},body:{color:theme.muted,fontSize:14,lineHeight:22}
});
