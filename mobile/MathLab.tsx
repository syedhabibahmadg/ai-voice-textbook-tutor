import {Motion} from './Motion';
import {mathSpeech,mathStepText} from './mathSpeech';
import {theme,Icon} from './ui';
import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TextInput,Keyboard,Pressable,ActivityIndicator,StyleSheet} from 'react-native';
import Workflow,{WorkflowData,LessonStage} from './Workflow';
import MathPlot,{Graph} from './MathPlot';
type Solution={result:string;verified:boolean;notice:string;workflow:WorkflowData;graph?:Graph|null};
type Props={onFocusBoard?:()=>void;narrationPlaying?:boolean;language:string;request:(path:string,body?:unknown,signal?:AbortSignal)=>Promise<any>;onNarrate:(text:string)=>Promise<boolean>;onStop:()=>void};
export default function MathLab({onFocusBoard,narrationPlaying=false,language,request,onNarrate,onStop}:Props){
 const speak=(text:string)=>onNarrate(mathSpeech(text,language));
 const urdu=language==='Urdu',roman=language==='Roman Urdu';
 const [expression,setExpression]=useState('2x + 3 = 11'),[solution,setSolution]=useState<Solution|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [targets,setTargets]=useState<string[]>([]);
 const [stage,setStage]=useState<LessonStage>('idle');
 const [session,setSession]=useState(0),[active,setActive]=useState(false),[done,setDone]=useState(false),[voice,setVoice]=useState(true),[paused,setPaused]=useState(false);
 const run=useRef(0);
 const selection=useRef({start:0,end:0}),input=useRef<TextInput>(null);

 const tr=(en:string,ur:string,ro:string)=>urdu?ur:roman?ro:en;
 function edit(next:string){
  if(solution||busy){run.current++;controller.current?.abort();onStop();setBusy(false);setActive(false);setSolution(null);setDone(false);setStage('idle');setPaused(false);}
  setError('');setExpression(next);
 }
 function insert(key:string){
  const {start,end}=input.current?.isFocused?.()?selection.current:{start:expression.length,end:expression.length};
  const next=expression.slice(0,start)+key+expression.slice(end);
  if(next.length>180)return;
  edit(next);const pos=start+key.length;
  input.current?.focus();requestAnimationFrame(()=>input.current?.setSelection?.(pos,pos));
 }
 const controller=useRef<AbortController|null>(null),voiceRef=useRef(voice);voiceRef.current=voice;
 useEffect(()=>{run.current++;controller.current?.abort();setSolution(null);setBusy(false);setActive(false);setStage('idle');setDone(false);setPaused(false);setError('');onStop();return()=>{run.current++;controller.current?.abort();};},[language]);
 async function begin(value:Solution,generation:number){
  setActive(false);setStage('introduction');
  const intro=value.workflow.introduction;
  const okay=!voiceRef.current||!intro||await speak(intro);
  if(generation!==run.current)return;
  if(!okay){setPaused(true);return;}
  setStage('steps');setSession(v=>v+1);setActive(true);
 }
 async function solve(){
  Keyboard?.dismiss();
  run.current++;controller.current?.abort();const abort=new AbortController();controller.current=abort;onStop();setBusy(true);setError('');setActive(false);setSolution(null);setDone(false);setPaused(false);
  try{const value=await request('/api/v1/math/solve',{expression,language},abort.signal);if(abort.signal.aborted)return;
   if(!value.workflow?.steps?.length||typeof value.result!=='string')throw new Error('Unexpected calculation response');
   setSolution(value);onFocusBoard?.();setBusy(false);await begin(value,run.current);
  }catch(e){if(!abort.signal.aborted)setError((e as Error).message);}finally{if(!abort.signal.aborted)setBusy(false);}
 }
 function replay(){onFocusBoard?.();run.current++;onStop();setPaused(false);setDone(false);if(solution)begin(solution,run.current);}
 const examples=[
  [tr('Linear','مساوات','Linear'),'3(x + 2) = 18'],[tr('Fractions','کسریں','Kasrein'),'1/2 + 3/4'],
  [tr('Quadratic','دو درجی','Quadratic'),'x² − 5x + 6 = 0'],[tr('Percentage','فیصد','Feesad'),'15% of 240'],
  [tr('Two equations','دو مساوات','Do equations'),'2x + y = 11; x − y = 1'],[tr('Derivative','مشتق','Derivative'),'d/dx (3x² + 2x − 5)']
 ];
 const voiceLabel=tr(voice?'Voice on':'Voice off',voice?'آواز چالو':'آواز بند',voice?'Awaz chalu':'Awaz band');
 function toggleVoice(){
  if(voice){run.current++;onStop();if(active||stage==='introduction'||stage==='conclusion'){setActive(false);setPaused(true);}}
  setVoice(v=>!v);
 }
 const button=(title:string,onPress:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={onPress} style={[s.button,disabled&&{opacity:.5}]}><Text style={s.buttonText}>{title}</Text></Pressable>;
 return <View style={s.root}>
  {!solution&&<Motion effect="rise" style={s.panel}>
   <View style={s.row}>
    <Text style={s.kicker}>{tr('WRITE A PROBLEM','اپنا سوال','APNA SAWAL')}</Text>
    <Pressable accessibilityLabel={voiceLabel} accessibilityRole="switch" accessibilityState={{checked:voice}} onPress={toggleVoice} style={s.voice}>
     <View style={[s.dot,{backgroundColor:voice?theme.lime:'#91a7a1'}]}/><Text style={s.voiceText}>{voiceLabel}</Text>
    </Pressable>
   </View>
   <TextInput ref={input} accessibilityLabel="Math problem" value={expression} maxLength={180} onSelectionChange={e=>selection.current=e.nativeEvent.selection} onChangeText={edit} multiline autoCapitalize="none" autoCorrect={false} style={s.input} placeholderTextColor="#74938A" placeholder="2x + 3 = 11"/>
   <View style={s.keys}>{['x','y','²','×','÷','=','%',';'].map(key=><Pressable key={key} accessibilityLabel={'Insert '+key} accessibilityRole="button" onPress={()=>insert(key)} style={({pressed})=>[s.key,pressed&&{backgroundColor:theme.primary,transform:[{scale:.93}]}]}><Text style={s.symbol}>{key}</Text></Pressable>)}</View>
   <View style={s.row}>
    <Pressable accessibilityRole="button" accessibilityLabel="Clear problem" onPress={()=>{edit('');input.current?.focus();}} style={s.clear}><Text style={s.voiceText}>{tr('Clear','صاف کریں','Saaf')}</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={tr('Solve & draw','حل کریں اور خاکہ بنائیں','Hal karein aur draw karein')} disabled={busy||!expression.trim()} onPress={solve} style={({pressed})=>[s.solve,(pressed||busy||!expression.trim())&&{opacity:.6}]}>
     <Text style={s.solveText}>{tr('Solve & draw','حل کریں اور خاکہ بنائیں','Hal karein aur draw karein')}</Text><Icon name="arrow" size={20}/>
    </Pressable>
   </View>
  </Motion>}
  {solution&&<View style={[s.row,{flexWrap:'wrap'}]}>
   <Pressable accessibilityRole="button" accessibilityLabel="Edit problem" onPress={()=>{edit(expression);onFocusBoard?.();}} style={s.link}><Icon name="back" size={17}/><Text style={s.name}>{tr('Edit problem','سوال بدلیں','Sawal badlein')}</Text></Pressable>
   <Pressable accessibilityLabel={voiceLabel} accessibilityRole="switch" accessibilityState={{checked:voice}} onPress={toggleVoice} style={s.voice}>
    <View style={[s.dot,{backgroundColor:voice?theme.lime:'#91a7a1'}]}/><Text style={s.voiceText}>{voiceLabel}</Text>
   </Pressable>
  </View>}
  {!solution&&!busy&&<>
   <Text style={s.title}>{tr('Try an example','مثال منتخب کریں','Misal chunein')}</Text>
   <View style={s.examples}>{examples.map(([name,value],i)=><Pressable key={value} accessibilityRole="button" accessibilityLabel={name} onPress={()=>edit(value)} style={({pressed})=>[s.example,{backgroundColor:['#E4F0FE','#F0EAFD','#E3F3E9','#FFF1D7','#FCEAE5','#E5F4F6'][i]},pressed&&{opacity:.65}]}>
    <View style={s.row}><Text style={s.name}>{name}</Text><Icon name="arrow" size={16}/></View><Text style={s.sample}>{value}</Text>
   </Pressable>)}</View>
   <Text style={s.hint}>{tr('Separate two equations with a semicolon. Use d/dx for polynomials up to x².','دو مساوات کے درمیان ؛ لکھیں۔ x² تک کے لیے d/dx استعمال کریں۔','Do equations ke darmiyan semicolon likhein. x² tak d/dx istemal karein.')}</Text>
  </>}
  {busy&&<ActivityIndicator accessibilityLabel="Calculating"/>}
  {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  {solution&&<>
   {done&&<Motion effect="pop" style={s.result}><View accessibilityLiveRegion="polite" style={{gap:10}}>
    <View style={s.row}><Text style={s.name}>{tr('ANSWER','جواب','JAWAB')}</Text>
     <View style={s.check}><Icon name={solution.verified?'check':'math'} color={theme.primary} size={16}/><Text style={s.name}>{solution.verified?tr('Checked','جانچ مکمل','Jaanch mukammal'):tr('Approximate','تقریباً','Taqreeban')}</Text></View>
    </View>
    <Text selectable style={s.resultText}>{solution.result}</Text>
    <Text style={s.hint}>{tr('Review the calculation below or replay the pen strokes.','نیچے پورا حل دیکھیں یا قلم دوبارہ چلائیں۔','Neeche poora hal dekhein ya dobara chalayein.')}</Text>
   </View></Motion>}
   {done&&solution.graph&&<MathPlot graph={solution.graph} session={session} language={language}/>}
   <Workflow highlightTargets={targets} narrationPlaying={narrationPlaying} stage={stage} data={solution.workflow} urdu={urdu} session={session} enabled={active} onStep={async i=>{
    const generation=run.current;
    const step=solution.workflow.steps[i],cues=[{text:mathStepText(step),targets:step.cues?.flatMap(cue=>cue.targets)??[]}];
    let ok=true;
    for(const cue of cues){if(generation!==run.current)return false;setTargets(cue.targets);ok=!voiceRef.current||await speak(cue.text);if(!ok)break;}
    if(generation!==run.current)return false;
    if(!ok)setPaused(true);return ok;
   }} onComplete={async()=>{const generation=run.current;setStage('conclusion');const closing=solution.workflow.conclusion;const okay=!voiceRef.current||!closing||await speak(closing);if(generation!==run.current)return;if(!okay){setPaused(true);return;}setStage('complete');setActive(false);setDone(true);setPaused(false);onFocusBoard?.();}} onReplay={replay} onReadStep={i=>speak(mathStepText(solution.workflow.steps[i]))}/>
   {paused&&<View style={s.result}><Text style={[s.hint,urdu&&{textAlign:'right',writingDirection:'rtl'}]}>{urdu?'وضاحت رک گئی ہے۔ آواز کے ساتھ دوبارہ چلائیں یا بغیر آواز جاری رکھیں۔':roman?'Wazahat ruk gayi. Dobara chalayein ya baghair awaz jari rakhein.':'Explanation paused. Replay with voice, or continue without voice.'}</Text>{button(urdu?'بغیر آواز جاری رکھیں':roman?'Baghair awaz jari rakhein':'Continue without voice',()=>{voiceRef.current=false;setVoice(false);replay();})}</View>}
  </>}
 </View>;
}
const s=StyleSheet.create({
 root:{gap:16},panel:{backgroundColor:theme.ink,borderRadius:25,padding:18,paddingTop:12,gap:14},
 row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 kicker:{flex:1,color:theme.lime,letterSpacing:1.2,fontSize:12,fontWeight:'800'},
 voice:{minHeight:44,backgroundColor:'#29514B',borderRadius:24,paddingHorizontal:13,flexDirection:'row',alignItems:'center',gap:8},
 dot:{height:8,width:8,borderRadius:4},voiceText:{color:'white',fontSize:14,fontWeight:'600'},
 input:{padding:16,fontSize:24,lineHeight:33,fontWeight:'600',borderRadius:16,minHeight:80,backgroundColor:'#F7FEFA',color:theme.ink,writingDirection:'ltr',textAlign:'left'},
 keys:{flexDirection:'row',flexWrap:'wrap',gap:6},key:{flexGrow:1,flexBasis:'21%',minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:11,backgroundColor:'#305853'},
 symbol:{color:'white',fontSize:21,fontWeight:'500'},clear:{justifyContent:'center',minHeight:48,paddingHorizontal:10},
 solve:{flex:1,minHeight:54,borderRadius:15,backgroundColor:theme.lime,padding:13,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10},
 solveText:{flexShrink:1,color:theme.ink,fontSize:16,fontWeight:'800',textAlign:'center'},
 title:{color:theme.ink,fontSize:21,fontWeight:'800',marginTop:5},
 hint:{fontSize:14,lineHeight:21,color:'#516961'},
 examples:{flexDirection:'row',flexWrap:'wrap',gap:10},
 example:{flexGrow:1,flexBasis:'46%',borderRadius:18,padding:14,gap:10,minHeight:98},
 name:{fontSize:13,fontWeight:'700',color:theme.primary,flexShrink:1},
 sample:{fontSize:17,fontWeight:'600',lineHeight:24,color:theme.ink,writingDirection:'ltr'},
 button:{backgroundColor:theme.primary,padding:16,borderRadius:14},buttonText:{fontSize:16,color:'white',textAlign:'center',fontWeight:'700'},
 error:{color:'#962D2D',lineHeight:23,backgroundColor:'#FEEDE9',padding:16,borderRadius:12},
 result:{padding:20,backgroundColor:'#E5F4E8',borderRadius:21,gap:10,borderColor:'#CAE4D3',borderWidth:1},
 check:{flexDirection:'row',alignItems:'center',gap:4,flexShrink:1},
 link:{backgroundColor:'white',paddingHorizontal:16,minHeight:46,flexDirection:'row',justifyContent:'space-between',alignItems:'center',borderRadius:13},
 resultText:{fontSize:29,lineHeight:38,fontWeight:'800',color:theme.ink,writingDirection:'ltr'}
});
