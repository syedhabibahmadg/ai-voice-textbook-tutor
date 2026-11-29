import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TextInput,Pressable,ActivityIndicator,StyleSheet} from 'react-native';
import Workflow,{WorkflowData,LessonStage} from './Workflow';
import MathPlot,{Graph} from './MathPlot';
type Solution={result:string;verified:boolean;notice:string;workflow:WorkflowData;graph?:Graph|null};
type Props={narrationPlaying?:boolean;language:string;request:(path:string,body?:unknown,signal?:AbortSignal)=>Promise<any>;onNarrate:(text:string)=>Promise<boolean>;onStop:()=>void};
export default function MathLab({narrationPlaying=false,language,request,onNarrate,onStop}:Props){
 const urdu=language==='Urdu',roman=language==='Roman Urdu';
 const [expression,setExpression]=useState('2x + 3 = 11'),[solution,setSolution]=useState<Solution|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [targets,setTargets]=useState<string[]>([]);
 const [stage,setStage]=useState<LessonStage>('idle');
 const [session,setSession]=useState(0),[active,setActive]=useState(false),[done,setDone]=useState(false),[voice,setVoice]=useState(true),[paused,setPaused]=useState(false);
 const run=useRef(0);
 const controller=useRef<AbortController|null>(null),voiceRef=useRef(voice);voiceRef.current=voice;
 useEffect(()=>{run.current++;controller.current?.abort();setSolution(null);setActive(false);setStage('idle');setDone(false);setPaused(false);setError('');onStop();return()=>{run.current++;controller.current?.abort();};},[language]);
 async function begin(value:Solution,generation:number){
  setActive(false);setStage('introduction');
  const intro=value.workflow.introduction;
  const okay=!voiceRef.current||!intro||await onNarrate(intro);
  if(generation!==run.current)return;
  if(!okay){setPaused(true);return;}
  setStage('steps');setSession(v=>v+1);setActive(true);
 }
 async function solve(){
  run.current++;controller.current?.abort();const abort=new AbortController();controller.current=abort;onStop();setBusy(true);setError('');setActive(false);setSolution(null);setDone(false);setPaused(false);
  try{const value=await request('/api/v1/math/solve',{expression,language},abort.signal);if(abort.signal.aborted)return;
   if(!value.workflow?.steps?.length||typeof value.result!=='string')throw new Error('Unexpected calculation response');
   setSolution(value);setBusy(false);await begin(value,run.current);
  }catch(e){if(!abort.signal.aborted)setError((e as Error).message);}finally{if(!abort.signal.aborted)setBusy(false);}
 }
 function replay(){run.current++;onStop();setPaused(false);setDone(false);if(solution)begin(solution,run.current);}
 const button=(title:string,onPress:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={onPress} style={[s.button,disabled&&{opacity:.5}]}><Text style={s.buttonText}>{title}</Text></Pressable>;
 return <View style={s.root}>
  <Text style={s.intro}>{urdu?'سوال لکھیں۔ ہر قدم کا حساب، جواب کی جانچ اور graph دیکھیں۔':roman?'Sawal likhein. Har qadam ka hisaab, jawab ki jaanch aur graph dekhein.':'Enter a problem. Watch each calculation, verify the answer and trace its graph.'}</Text>
  <Text style={s.hint}>{urdu?'عدد، کسر اور x والی linear / quadratic equations۔ Calculus ابھی شامل نہیں۔':roman?'Adad, fractions aur x wali linear / quadratic equations. Calculus abhi shamil nahi.':'Arithmetic, fractions and linear / quadratic equations in x. Calculus is not supported yet.'}</Text>
  <TextInput accessibilityLabel="Math problem" value={expression} maxLength={180} onChangeText={setExpression} autoCapitalize="none" autoCorrect={false} style={s.input} placeholder="x^2 - 5x + 6 = 0"/>
  <View style={s.examples}>{['2x + 3 = 11','x^2 - 5x + 6 = 0','3(x + 2) = 18','1/2 + 3/4'].map(value=><Pressable key={value} accessibilityRole="button" onPress={()=>setExpression(value)} style={s.example}><Text style={s.hint}>{value}</Text></Pressable>)}</View>
  {button(urdu?'حل کریں اور خاکہ بنائیں':roman?'Hal karein aur draw karein':'Solve & draw',solve,busy||!expression.trim())}
  {button(urdu?(voice?'آواز چالو':'آواز بند'):roman?(voice?'Awaz chalu':'Awaz band'):(voice?'Voice on':'Voice off'),()=>{if(voice){run.current++;onStop();if(active||stage==='introduction'||stage==='conclusion'){setActive(false);setPaused(true);}}setVoice(v=>!v);})}
  {busy&&<ActivityIndicator accessibilityLabel="Calculating"/>}
  {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  {solution&&<>
   {(done||stage==='conclusion')&&<View style={s.result}><Text selectable style={s.resultText}>{solution.result}</Text><Text style={s.hint}>{solution.notice}</Text></View>}
   <Workflow highlightTargets={targets} narrationPlaying={narrationPlaying} stage={stage} data={solution.workflow} urdu={urdu} session={session} enabled={active} onStep={async i=>{
    const generation=run.current;
    const step=solution.workflow.steps[i],cues=step.cues?.length?step.cues:[{text:step.explanation??step.detail,targets:[]}];
    let ok=true;
    for(const cue of cues){if(generation!==run.current)return false;setTargets(cue.targets);ok=!voiceRef.current||await onNarrate(cue.text);if(!ok)break;}
    if(generation!==run.current)return false;
    if(!ok)setPaused(true);return ok;
   }} onComplete={async()=>{const generation=run.current;setStage('conclusion');const closing=solution.workflow.conclusion;const okay=!voiceRef.current||!closing||await onNarrate(closing);if(generation!==run.current)return;if(!okay){setPaused(true);return;}setStage('complete');setDone(true);setPaused(false);}} onReplay={replay} onReadStep={i=>onNarrate(solution.workflow.steps[i].explanation??solution.workflow.steps[i].detail)}/>
   {paused&&<View style={s.result}><Text style={s.hint}>{urdu?'وضاحت رک گئی ہے۔ آواز کے ساتھ دوبارہ چلائیں یا بغیر آواز جاری رکھیں۔':roman?'Wazahat ruk gayi. Dobara chalayein ya baghair awaz jari rakhein.':'Explanation paused. Replay with voice, or continue without voice.'}</Text>{button(urdu?'بغیر آواز جاری رکھیں':roman?'Baghair awaz jari rakhein':'Continue without voice',()=>{voiceRef.current=false;setVoice(false);replay();})}</View>}
   {done&&solution.graph&&<MathPlot graph={solution.graph} session={session} language={language}/>}
  </>}
 </View>;
}
const s=StyleSheet.create({root:{gap:16},intro:{fontSize:18,lineHeight:27,color:'#204c3c'},hint:{fontSize:14,lineHeight:22,color:'#536d67'},input:{padding:18,fontSize:21,backgroundColor:'white',borderWidth:1,borderColor:'#87aaa0',borderRadius:14,writingDirection:'ltr'},examples:{flexDirection:'row',flexWrap:'wrap',gap:8},example:{padding:10,backgroundColor:'#e5edf5',borderRadius:10},button:{backgroundColor:'#dcefe9',padding:16,borderRadius:14,borderWidth:1,borderColor:'#bbd8cc'},buttonText:{fontSize:16,color:'#205948',textAlign:'center',fontWeight:'700'},error:{color:'#a72c2c',lineHeight:24},result:{padding:16,backgroundColor:'#fffefa',borderRadius:16,gap:8},resultText:{fontSize:23,fontWeight:'800',color:'#195a88',writingDirection:'ltr'}});
