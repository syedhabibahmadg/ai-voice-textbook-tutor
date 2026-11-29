import VoiceTests from './VoiceTests';
import MathLab from './MathLab';
import MathPlot,{Graph} from './MathPlot';
import Home from './Home';
import * as FileSystem from 'expo-file-system/legacy';
import Workflow,{WorkflowData,LessonStage} from './Workflow';
import {StatusBar} from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorderState, useAudioRecorder, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as Speech from 'expo-speech';
import { voiceActivity } from './voiceActivity';
import { narrationChunks,plainText,lessonIntroduction,lessonConclusion } from './narration';
import { retryVoice } from './voiceRetry';
import {AudioQueue} from './audioQueue';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeServer, requestServer, transcribeAudio } from './server';
function Button({title,onPress,disabled=false}:{title:string;onPress:()=>void;disabled?:boolean}) {
 return <Pressable accessibilityRole="button" accessibilityState={{disabled}} accessibilityLabel={title} disabled={disabled} onPress={onPress} style={({pressed})=>[s.action,disabled&&s.actionDisabled,pressed&&!disabled&&s.actionPressed]}><Text style={[s.actionText,disabled&&s.actionTextDisabled]}>{title}</Text></Pressable>;
}
type Book = { id: string; title: string; status: string; chunk_count?: number };
type Chapter = { chapter_title?:string; id: string; page_start: number; page_end: number };
type Citation = { id: string; title: string; page: number; source_url: string };
type Answer = { graph?:Graph|null;notice?:string;workflow?:WorkflowData|null; answer: string; grounded: boolean; citations: Citation[]; provider:string; model?:string; mode:string };
type Screen = 'welcome' | 'grade' | 'subject' | 'book' | 'chapter' | 'chat' | 'settings' | 'math' | 'tests';
export default function App() {
 const [base, setBase] = useState('');
 const [serverDraft, setServerDraft] = useState('');
 const [connection, setConnection] = useState('Disconnected');
 const [aiLabel,setAiLabel]=useState('AI Server Offline');
 const [language,setLanguage]=useState('English');
 const [transcribing,setTranscribing]=useState(false);
 const [speechState,setSpeechState]=useState('Stopped');
 const [voiceIssue,setVoiceIssue]=useState(''),[textLesson,setTextLesson]=useState(false);
 const voiceTextOnly=useRef(false);
 const [showText,setShowText]=useState(false);
 const speech=useRef({sentences:[] as string[],index:0,epoch:0,language:'en',waiting:false,resolve:null as ((value:boolean)=>void)|null,abort:null as AbortController|null,timer:null as ReturnType<typeof setTimeout>|null});
 const [highlightTargets,setHighlightTargets]=useState<string[]>([]);
 const [lessonStage,setLessonStage]=useState<LessonStage>('idle');
 const [lessonSession,setLessonSession]=useState(0),[lessonActive,setLessonActive]=useState(false);
 const lessonEpoch=useRef(0);
 const replayStarting=useRef(false);
 const recordedDemo=useRef(false);
 const pendingDemo=useRef(false);
 const playbackOnly=useRef(false);
 const preparedAudio=useRef(new AudioQueue<{audio_url:string}>());
 const englishCloud=useRef(false),deviceEnglish=useRef<boolean|null>(null);
 const [storageReady, setStorageReady] = useState(false);
 useEffect(() => {
  AsyncStorage.multiGet(['tutor.server.v1','tutor.language.v1']).then(values => {
   const saved=values[0][1];const preferred=values[1][1];
   if(preferred&&['English','Urdu','Roman Urdu'].includes(preferred))setLanguage(preferred);
   if (saved) { const url=normalizeServer(saved); setBase(url); setServerDraft(url); }
  }).catch(() => setError('Could not load saved server settings. Please save the address again.')).finally(()=>setStorageReady(true));
 }, []);
 const [screen, setScreen] = useState<Screen>('welcome');
 const settingsReturn=useRef<Screen>('welcome');
 const scroll=useRef<ScrollView>(null);
 useEffect(()=>{scroll.current?.scrollTo({y:0,animated:false});},[screen]);
 function openSettings(){settingsReturn.current=screen;setScreen('settings');}
 const [grade, setGrade] = useState<number>(); const [subject, setSubject] = useState('');
 const [book, setBook] = useState<Book>(); const [chapter, setChapter] = useState<Chapter>();
 const [items, setItems] = useState<Array<number | string | Book | Chapter>>([]);
 const [busy, setBusy] = useState(false); const [error, setError] = useState('');
 const [answers, setAnswers] = useState<Array<{question:string; result:Answer}>>([]);
 const languageQuestion=useRef<{question:string;result:Answer}|undefined>(undefined);
 const [recording, setRecording] = useState(false);
 const [micEnabled,setMicEnabled]=useState(false),[micSwitching,setMicSwitching]=useState(false);
 const micWanted=useRef(false),micChanging=useRef(false);
 const [voiceActive,setVoiceActive]=useState(false);
 const [voicePhase,setVoicePhase]=useState('Ready');
 const voice=useRef({active:false,processing:false,started:0,lastSound:0,heard:false,epoch:0,monitor:false,bargeSamples:0,trimStart:0,utteranceAt:0,abort:null as AbortController|null});
 const startListeningRef=useRef<()=>Promise<void>>(async()=>{});
 const finishListeningRef=useRef<()=>Promise<void>>(async()=>{});
 const contextEpoch = useRef(0);
 useEffect(() => { contextEpoch.current++; speech.current.epoch++; Speech.stop(); setSpeechState('Stopped'); setAnswers([]);languageQuestion.current=undefined;setBusy(false); }, [base, grade, subject, book?.id, chapter?.id]);
 useEffect(()=>{
  let active=true;
  if(base) requestServer(base,'/api/v1/ai/status?check=true').then(status=>{
   if(!active)return;
   setAiLabel(status.measurements?.groq?.availability==='connected'?'Groq AI Connected':status.groq_availability==='verified_models_api'?'Groq models available':status.ollama_reachable&&status.ollama_model_installed?'Local model available':'Textbook Search Mode');
  }).catch(()=>{if(active)setAiLabel('AI Server Offline');});
  return()=>{active=false;};
 },[base]);
 const recorder = useAudioRecorder({...RecordingPresets.HIGH_QUALITY,sampleRate:16000,numberOfChannels:1,bitRate:32000,isMeteringEnabled:true,android:{...RecordingPresets.HIGH_QUALITY.android,audioSource:'voice_communication'}});
 const recorderState=useAudioRecorderState(recorder,150);
 const voicePlayer=useAudioPlayer(null);
 const voicePlayback=useAudioPlayerStatus(voicePlayer);
 const edgeSpeaking=useRef(false);
 useEffect(()=>{if(voicePlayback.didJustFinish&&edgeSpeaking.current){edgeSpeaking.current=false;speech.current.index++;speakNext(speech.current.epoch);}},[voicePlayback.didJustFinish]);
 function settleNarration(okay:boolean){
  if(speech.current.timer)clearTimeout(speech.current.timer);speech.current.timer=null;
  const resolve=speech.current.resolve;speech.current.resolve=null;resolve?.(okay);
 }
 function stopNarration(){
  speech.current.epoch++;speech.current.abort?.abort();speech.current.abort=null;
  speech.current.waiting=false;setVoiceIssue('');
  settleNarration(false);edgeSpeaking.current=false;voicePlayer.pause();setSpeechState('Stopped');
  return Speech.stop();
 }
 function stopLesson(){setHighlightTargets([]);setLessonStage('idle');lessonEpoch.current++;setLessonActive(false);preparedAudio.current.clear();stopNarration();}
 function endConversation(){
  setBusy(false);
  micWanted.current=false;setMicEnabled(false);
  playbackOnly.current=false;
  voice.current.active=false;voice.current.monitor=false;voice.current.abort?.abort();voice.current.epoch++;setVoiceActive(false);setVoicePhase('Ready');
  stopLesson();
  if(recorder.isRecording)recorder.stop().catch(()=>{});
  setRecording(false);
 }
 useEffect(()=>{if(screen!=='chat')endConversation();},[screen,base,book?.id,chapter?.id]);
 useEffect(()=>{const subscription=AppState.addEventListener('change',state=>{if(state!=='active')endConversation();});return()=>{subscription.remove();voice.current.active=false;voice.current.epoch++;lessonEpoch.current++;preparedAudio.current.clear();speech.current.epoch++;speech.current.abort?.abort();settleNarration(false);Speech.stop();if(recorder.isRecording)recorder.stop().catch(()=>{});};},[recorder.id]);
 useEffect(()=>{
  if(!recording||!micWanted.current||!voice.current.active||voice.current.processing)return;
  const action=voiceActivity(voice.current,recorderState.metering,Date.now());
  if(action==='interrupt'){
   stopLesson();setVoicePhase('Listening');
  }else if(action==='submit'){finishListeningRef.current();}
  else if(action==='timeout'){endConversation();setError('No speech detected. Tap the microphone and speak closer to your phone.');}

 },[recorderState,recording]);
 async function api(path:string, body?:unknown, signal?:AbortSignal) {
  try {const result=await requestServer(base,path,body,signal);setConnection('Connected');return result;}
  catch(error){setConnection('Disconnected');throw error;}
 }
 async function connectServer() {
  setBusy(true);setError('');setConnection('Connecting…');
  try {
   const url=normalizeServer(serverDraft);
   const result=await requestServer(url,'/health');
   if(result.status!=='ok')throw new Error('This server did not return the expected health response.');
   await AsyncStorage.setItem('tutor.server.v1',url);
   setBase(url);setServerDraft(url);setConnection('Connected');setAnswers([]);
  }catch(error){setConnection('Disconnected');setError((error as Error).message);}finally{setBusy(false);}
 }
 async function chooseLanguage(chosen:string){
  if(chosen===language)return;
  const previous=answers[answers.length-1]??languageQuestion.current;languageQuestion.current=previous;
  endConversation();const change=++contextEpoch.current;setLanguage(chosen);setAnswers([]);setError('');
  const controller=new AbortController();voice.current.abort=controller;
  try{
   await AsyncStorage.setItem('tutor.language.v1',chosen);
   if(change!==contextEpoch.current)return;
   if(previous&&book&&base){
    setBusy(true);
    const result:Answer=await api('/api/v1/chat',{grade,subject,textbook:book.id,chapter:chapter?.id??null,query:previous.question,language:chosen,history:[]},controller.signal);
    if(change!==contextEpoch.current||controller.signal.aborted)return;
    if(typeof result.answer!=='string'||!Array.isArray(result.citations))throw new Error('Unexpected tutor response.');
    setAnswers([{question:previous.question,result}]);setShowText(false);
   }
  }catch(error){if(change===contextEpoch.current&&!controller.signal.aborted)setError((error as Error).message);}
  finally{if(change===contextEpoch.current)setBusy(false);}
 }
 useEffect(() => {
  let active = true;
  const paths:Partial<Record<Screen,string>> = {grade:'/api/v1/grades',subject:`/api/v1/subjects?grade=${grade}`,book:`/api/v1/textbooks?grade=${grade}&subject=${encodeURIComponent(subject)}`,chapter:`/api/v1/chapters?textbook=${book?.id}`};
  if (paths[screen]) {setBusy(true);setError('');setItems([]); api(paths[screen]!).then(x=>{if(!Array.isArray(x))throw new Error('Unexpected catalog response. Check the server URL and logs.');if(active)setItems(x);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setBusy(false);});}
  return ()=>{active=false;};
 }, [screen,base,grade,subject,book?.id]);
 async function startListening(mode: 'Listening'|'Speaking'='Listening'){
  if(!voice.current.active||voice.current.processing)return;
  if(recordedDemo.current||playbackOnly.current||!micWanted.current){setVoicePhase(mode==='Speaking'?'Speaking':'Ready');return;}
  const epoch=voice.current.epoch;
  try{
   if(!voice.current.active||epoch!==voice.current.epoch)return;
   await setAudioModeAsync({allowsRecording:true,playsInSilentMode:true,interruptionMode:'mixWithOthers'});
   await recorder.prepareToRecordAsync();
   if(!voice.current.active||epoch!==voice.current.epoch)return;
   recorder.record();voice.current.started=Date.now();voice.current.utteranceAt=Date.now();voice.current.lastSound=Date.now();voice.current.heard=false;voice.current.trimStart=0;voice.current.bargeSamples=0;voice.current.monitor=mode==='Speaking';
   setRecording(true);setVoicePhase(mode);
  }catch(e){endConversation();setError((e as Error).message);}
 }
 startListeningRef.current=startListening;
 async function finishListening(){
  if(voice.current.processing||!voice.current.active||!book)return;
  voice.current.processing=true;voice.current.abort=new AbortController();const signal=voice.current.abort.signal;const epoch=voice.current.epoch;const context=contextEpoch.current;
  const valid=()=>voice.current.active&&epoch===voice.current.epoch&&context===contextEpoch.current;
  try{
   await recorder.stop();setRecording(false);await setAudioModeAsync({allowsRecording:false,playsInSilentMode:true});
   if(!valid())return;
   if(!recorder.uri)throw new Error('Recording was unavailable. Please try again.');
   setVoicePhase('Understanding');setTranscribing(true);
   const question=(await transcribeAudio(base,recorder.uri,language==='Urdu'?'ur':language==='English'?'en':'auto',voice.current.trimStart,signal)).trim();
   setTranscribing(false);if(!valid())return;
   if(!question)throw new Error('I could not hear a question. Please try again.');
   setVoicePhase('Thinking');setBusy(true);
   const result:Answer=await api('/api/v1/chat',{grade,subject,textbook:book.id,chapter:chapter?.id??null,query:question,language,history:answers.slice(-4).map(a=>a.question)},signal);
   if(!valid())return;
   if(typeof result.answer!=='string'||!Array.isArray(result.citations))throw new Error('Unexpected tutor response.');
   setAnswers(x=>[...x,{question,result}]);setShowText(false);setBusy(false);setVoicePhase('Speaking');setAiLabel(result.provider==='groq'?'Groq AI Connected':result.provider==='ollama'?'Local Model Connected':result.provider==='local_math'?'Verified local calculation':'Textbook Search Mode');voice.current.processing=false;
   await speakAnswer(result.answer,result.workflow);
  }catch(e){if(valid()){endConversation();setError((e as Error).message);}}
  finally{voice.current.processing=false;setTranscribing(false);setBusy(false);}
 }
 finishListeningRef.current=finishListening;
 async function toggleConversation(){
  if(voice.current.active){endConversation();return;}
  if(voice.current.processing)return;
  recordedDemo.current=false;playbackOnly.current=false;
  setError('');
  const permission=await AudioModule.requestRecordingPermissionsAsync();
  if(!permission.granted){setError('Allow microphone access to talk to your tutor.');return;}
  micWanted.current=true;setMicEnabled(true);
  voice.current.active=true;voice.current.epoch++;setVoiceActive(true);await startListening();
 }
 async function toggleMicrophone(){
  if(micChanging.current)return;micChanging.current=true;setMicSwitching(true);
  const epoch=voice.current.epoch;
  try{
   if(micWanted.current){
    micWanted.current=false;setMicEnabled(false);voice.current.monitor=false;
    if(recorder.isRecording)await recorder.stop();setRecording(false);
    if(voicePhase==='Listening')setVoicePhase('Ready');
   }else{
    const permission=await AudioModule.requestRecordingPermissionsAsync();
    if(epoch!==voice.current.epoch)return;
    if(!permission.granted){setError('Allow microphone access to ask a question.');return;}
    recordedDemo.current=false;playbackOnly.current=false;micWanted.current=true;setMicEnabled(true);
    if(!voice.current.active){voice.current.active=true;voice.current.epoch++;setVoiceActive(true);}
    if(!voice.current.processing)await startListening(speechState==='Playing'||speechState==='Preparing voice'?'Speaking':'Listening');
   }
  }catch(error){micWanted.current=false;setMicEnabled(false);setError((error as Error).message);}
  finally{micChanging.current=false;setMicSwitching(false);}
 }
 async function speakNext(epoch:number){
  if(epoch!==speech.current.epoch)return;
  if(speech.current.timer)clearTimeout(speech.current.timer);
  const sentence=speech.current.sentences[speech.current.index];
  if(!sentence){
   setSpeechState('Stopped');settleNarration(true);return;
  }
  const fail=(message:string)=>{
   if(epoch!==speech.current.epoch||!voice.current.active)return;
   if(speech.current.timer)clearTimeout(speech.current.timer);speech.current.timer=null;
   speech.current.waiting=true;edgeSpeaking.current=false;voicePlayer.pause();Speech.stop();setSpeechState('Paused');
   setVoiceIssue(language==='Urdu'?'آواز ابھی نہیں آ رہی۔ آپ کا جواب محفوظ ہے۔ اسی جگہ سے دوبارہ کوشش کریں، یا لکھا ہوا جواب پڑھتے ہوئے خاکہ مکمل کریں۔':`Voice is unavailable. Your answer is kept. Retry this step, or continue with text. (${message})`);
  };
  speech.current.timer=setTimeout(()=>fail('Voice playback timed out. Replay the lesson or ask again.'),240000);
  try{
   if(speech.current.language==='ur'||englishCloud.current){
    setSpeechState('Preparing voice');
    const audio=await voiceClip(sentence);
    if(epoch!==speech.current.epoch||!voice.current.active)return;
    edgeSpeaking.current=true;voicePlayer.replace({uri:base+audio.audio_url});voicePlayer.play();setSpeechState('Playing');
   }else{
    setSpeechState('Playing');
    Speech.speak(sentence,{language:speech.current.language,onDone:()=>{if(epoch===speech.current.epoch&&!speech.current.waiting&&!englishCloud.current){speech.current.index++;speakNext(epoch);}},onError:()=>{if(epoch===speech.current.epoch){englishCloud.current=true;speakNext(epoch);}}});
   }
  }catch(error){fail((error as Error).message);}
 }
 function voiceClip(text:string,consume=true){
  const responseLanguage=language==='Urdu'?'Urdu':'English';
  return preparedAudio.current.get(base+'\n'+responseLanguage+'\n'+text,signal=>retryVoice(()=>requestServer(base,'/api/v1/speech/synthesize',{text,language:responseLanguage},signal),signal),consume);
 }
 function prepareStep(workflow:WorkflowData,index:number){
  if((language!=='Urdu'&&!englishCloud.current)||voiceTextOnly.current)return;
  const step=workflow.steps[index];if(!step)return;
  const text=narrationChunks(step.cues?.[0]?.text??step.explanation??`${step.label}. ${step.detail}`)[0];
  if(text)voiceClip(text,false).catch(()=>{});
 }
 async function hasDeviceEnglish(){
  if(deviceEnglish.current!==null)return deviceEnglish.current;
  const available=await new Promise<boolean>(resolve=>{
   const timer=setTimeout(()=>resolve(false),1200);
   Speech.getAvailableVoicesAsync().then(voices=>{clearTimeout(timer);resolve(voices.some(v=>v.language.toLowerCase().startsWith('en')));}).catch(()=>{clearTimeout(timer);resolve(false);});
  });deviceEnglish.current=available;return available;
 }
 async function narrate(text:string):Promise<boolean>{
  if(voiceTextOnly.current)return true;
  const stopping=stopNarration(),epoch=speech.current.epoch;
  await stopping;if(epoch!==speech.current.epoch||!voice.current.active)return false;
  speech.current.sentences=narrationChunks(text);speech.current.index=0;speech.current.language=language==='Urdu'?'ur':'en';speech.current.abort=new AbortController();
  const done=new Promise<boolean>(resolve=>{speech.current.resolve=resolve;});
  speakNext(epoch);return done;
 }
 async function resumeListening(session:number){
  if(session!==lessonEpoch.current||!voice.current.active)return;
  setLessonActive(false);
  if(playbackOnly.current){voice.current.active=false;setVoiceActive(false);setVoicePhase('Ready');playbackOnly.current=false;return;}
  try{
   if(recorder.isRecording)await recorder.stop();
   if(session!==lessonEpoch.current||!voice.current.active)return;
   setRecording(false);voice.current.monitor=false;await startListeningRef.current();
  }catch{if(session===lessonEpoch.current){endConversation();setError('Could not restart listening. Tap to talk again.');}}
 }
 async function speakAnswer(text:string,workflow?:WorkflowData|null){
  voiceTextOnly.current=false;setTextLesson(false);
  stopLesson();const session=lessonEpoch.current,conversationEpoch=voice.current.epoch;
  const intro=workflow?(workflow.introduction??(workflow.complete_sections?lessonIntroduction(text):'')):'';
  if(intro)setLessonStage('introduction');
  if(language!=='Urdu'){
   englishCloud.current=!await hasDeviceEnglish();
   if(session!==lessonEpoch.current||!voice.current.active)return;
  }
  if(!voice.current.active||conversationEpoch!==voice.current.epoch||session!==lessonEpoch.current)return;
  await startListening('Speaking');
  if(!voice.current.active||conversationEpoch!==voice.current.epoch||session!==lessonEpoch.current)return;
  if(workflow){
   prepareStep(workflow,0);
   if(intro&&!await narrate(intro))return;
   if(session!==lessonEpoch.current||!voice.current.active)return;
   setLessonStage('steps');setLessonSession(session);setLessonActive(true);return;
  }
  if(await narrate(text))await resumeListening(session);
 }
 function retryFailedVoice(){
  if(!speech.current.waiting||!voice.current.active)return;
  speech.current.waiting=false;setVoiceIssue('');speakNext(speech.current.epoch);
 }
 function continueTextLesson(){
  if(!speech.current.waiting)return;
  voiceTextOnly.current=true;setTextLesson(true);speech.current.waiting=false;setVoiceIssue('');
  speech.current.index=speech.current.sentences.length;speakNext(speech.current.epoch);
 }
 async function explainStep(workflow:WorkflowData,index:number,session:number){
  if(session!==lessonEpoch.current||!voice.current.active)return false;
  const step=workflow.steps[index];
  prepareStep(workflow,index+1);
  const cues=step.cues?.length?step.cues:[{text:step.explanation??`${step.label}. ${step.detail}`,targets:[]}];
  for(let i=0;i<cues.length;i++){
   if(session!==lessonEpoch.current||!voice.current.active)return false;
   setHighlightTargets(cues[i].targets);
   if(cues[i+1]&&(language==='Urdu'||englishCloud.current)&&!voiceTextOnly.current)voiceClip(narrationChunks(cues[i+1].text)[0],false).catch(()=>{});
   if(!await narrate(cues[i].text))return false;
  }
  return session===lessonEpoch.current&&voice.current.active;
 }
 async function completeLesson(text:string,session:number,workflow?:WorkflowData){
  if(session!==lessonEpoch.current||!voice.current.active)return;
  // When all numbered paragraphs were spoken verbatim, do not repeat the whole answer.
  const closing=workflow?.conclusion||lessonConclusion(text)||(workflow?.complete_sections?(language==='Urdu'?'پورا خاکہ تیار ہے۔ آپ کسی حصے پر دباکر اسے بڑا دیکھ سکتے ہیں۔':'The full diagram is ready. Tap any step to inspect it.'):text);
  setHighlightTargets([]);setLessonStage('conclusion');
  if(await narrate(closing)){setLessonStage('complete');await resumeListening(session);}
 }
 async function replayLesson(){
  const latest=answers[answers.length-1]?.result;if(!latest?.workflow)return;
  if(replayStarting.current)return;replayStarting.current=true;
  stopLesson();voice.current.abort?.abort();voice.current.epoch++;voice.current.processing=false;
  const requestEpoch=voice.current.epoch;
  try{
   if(recorder.isRecording)await recorder.stop();setRecording(false);
   const permission=recordedDemo.current?{granted:true}:await AudioModule.requestRecordingPermissionsAsync();
   if(requestEpoch!==voice.current.epoch)return;
   if(!permission.granted){endConversation();setError('Allow microphone access to replay with voice and interruption.');return;}
   voice.current.active=true;setVoiceActive(true);setError('');await speakAnswer(latest.answer,latest.workflow);
  }catch(error){if(requestEpoch===voice.current.epoch){endConversation();setError((error as Error).message);}}
  finally{replayStarting.current=false;}
 }
 async function interruptReply(){
  if(!voice.current.active||voice.current.processing)return;
  if(playbackOnly.current){endConversation();return;}
  stopLesson();await Speech.stop();
  try{if(recorder.isRecording)await recorder.stop();setRecording(false);voice.current.monitor=false;await startListening();}
  catch{endConversation();setError('Tap to talk again.');}
 }
 async function readTextAloud(text:string){
  micWanted.current=false;setMicEnabled(false);
  stopLesson();voice.current.abort?.abort();voice.current.epoch++;voice.current.processing=false;
  const requestEpoch=voice.current.epoch;playbackOnly.current=true;voiceTextOnly.current=false;setTextLesson(false);
  try{
   if(recorder.isRecording)await recorder.stop();if(requestEpoch!==voice.current.epoch)return;
   setRecording(false);await setAudioModeAsync({allowsRecording:false,playsInSilentMode:true});
   if(language!=='Urdu')englishCloud.current=!await hasDeviceEnglish();
   if(requestEpoch!==voice.current.epoch)return;
   voice.current.active=true;setVoiceActive(true);setVoicePhase('Speaking');setError('');
   const session=lessonEpoch.current;if(await narrate(text))await resumeListening(session);
  }catch(error){if(requestEpoch===voice.current.epoch){endConversation();setError((error as Error).message);}}
 }
 async function mathNarration(text:string):Promise<boolean>{
  if(voiceTextOnly.current)return true;
  const epoch=voice.current.epoch;
  try{
   await setAudioModeAsync({allowsRecording:false,playsInSilentMode:true});
   if(language!=='Urdu')englishCloud.current=!await hasDeviceEnglish();
   if(epoch!==voice.current.epoch)return false;
   voice.current.active=true;setVoiceActive(true);setVoicePhase('Speaking');
   const okay=await narrate(text);
   if(epoch===voice.current.epoch){voice.current.active=false;setVoiceActive(false);setVoicePhase('Ready');}
   return okay;
  }catch{return false;}
 }
 async function openVoiceTest(chosen:string,level:number){
  if(busy)return;
  endConversation();setBusy(true);setError('');
  const controller=new AbortController();voice.current.abort=controller;
  try{
   const list:Book[]=await api(`/api/v1/textbooks?grade=${level}&subject=${encodeURIComponent(chosen)}`,undefined,controller.signal);
   if(controller.signal.aborted)return;
   const ready=list.find(item=>item.chunk_count);
   if(!ready)throw new Error(language==='Urdu'?'اس subject کی کتاب ابھی تیار نہیں۔':'This subject has no ready textbook yet.');
   pendingDemo.current=true;setGrade(level);setSubject(chosen);setBook(ready);setChapter(undefined);setAnswers([]);setScreen('chat');
  }catch(e){if(!controller.signal.aborted)setError((e as Error).message);}finally{if(!controller.signal.aborted)setBusy(false);}
 }
 async function askRecordedDemo(){
  if(!book||busy)return;
  if(chapter){pendingDemo.current=true;setChapter(undefined);return;}
  endConversation();recordedDemo.current=true;playbackOnly.current=true;voice.current.active=true;voice.current.epoch++;setVoiceActive(true);
  voice.current.processing=true;voice.current.abort=new AbortController();const signal=voice.current.abort.signal,epoch=voice.current.epoch,context=contextEpoch.current;
  const valid=()=>voice.current.active&&epoch===voice.current.epoch&&context===contextEpoch.current;
  try{
   setError('');setVoicePhase('Understanding');setBusy(true);
   const sampleLanguage=language==='Urdu'?'Urdu':'English';
   let uri=base+`/api/v1/speech/demo-question?subject=${encodeURIComponent(subject)}&grade=${grade}&language=${sampleLanguage}`;
   if(Platform.OS!=='web'){
    if(!FileSystem.cacheDirectory)throw new Error('Audio cache is unavailable.');
    const download=await FileSystem.downloadAsync(uri,FileSystem.cacheDirectory+`tutor-demo-${grade}-${subject}-${sampleLanguage}.mp3`);
    if(download.status!==200)throw new Error('Could not download the sample question. Restart your backend.');
    uri=download.uri;
   }
   if(!valid())return;
   await setAudioModeAsync({allowsRecording:false,playsInSilentMode:true});
   // Play the exact prerecorded question before sending its real audio to transcription.
   speech.current.sentences=[];speech.current.index=0;
   const heard=new Promise<boolean>(resolve=>{speech.current.resolve=resolve;});
   speech.current.timer=setTimeout(()=>{settleNarration(false);},30000);
   edgeSpeaking.current=true;voicePlayer.replace({uri});voicePlayer.play();
   if(!await heard){if(valid())throw new Error('Sample question audio did not finish. Try again.');return;}
   if(!valid())return;
   const question=await transcribeAudio(base,uri,language==='Urdu'?'ur':'en',0,signal);if(!valid())return;
   setVoicePhase('Thinking');
   const result:Answer=await api('/api/v1/chat',{grade,subject,textbook:book.id,chapter:null,query:question,language,history:[]},signal);
   if(!valid())return;
   if(typeof result.answer!=='string'||!Array.isArray(result.citations))throw new Error('Unexpected tutor response.');
   setAnswers(x=>[...x,{question,result}]);setShowText(false);setBusy(false);voice.current.processing=false;setAiLabel(result.provider==='local_math'?'Verified local calculation':result.provider==='groq'?'Groq AI Connected':'Textbook Search Mode');
   await speakAnswer(result.answer,result.workflow);
  }catch(error){if(valid()){endConversation();setError((error as Error).message);setBusy(false);}}
  finally{if(epoch===voice.current.epoch){voice.current.processing=false;setBusy(false);}}
 }
 useEffect(()=>{
  if(screen==='chat'&&book&&pendingDemo.current&&!busy){pendingDemo.current=false;askRecordedDemo();}
 },[screen,book,chapter,busy]);
 const currentWorkflow=React.useMemo(()=>{const value=answers.length?answers[answers.length-1].result.workflow:null;return value?{...value,subject:value.subject??subject}:null;},[answers,subject]);
 const previous:Record<Screen,Screen>={welcome:'welcome',grade:'welcome',subject:'grade',book:'subject',chapter:'book',chat:'chapter',settings:settingsReturn.current,math:'welcome',tests:'welcome'};
 return <SafeAreaView style={[s.root,screen==='welcome'&&{backgroundColor:'#f6f5f0'},Platform.OS==='web'&&{width:'100%',maxWidth:520,alignSelf:'center'}]}><StatusBar style="dark"/><ScrollView ref={scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
  {screen!=='welcome'&&<>  <View style={s.top}><Text style={s.brand}>TEXTBOOK / TUTOR</Text><Button title="Settings" onPress={openSettings}/></View>
  <Text accessibilityLiveRegion="polite" style={s.muted}>{aiLabel}</Text>
  <Text style={s.heading}>{screen==='chat'?'Let’s learn together':screen==='chapter'?'Your study space':screen==='grade'?'Choose your class':screen==='subject'?'Explore subjects':screen==='book'?'Your textbooks':screen==='math'?(language==='Urdu'?'حساب کی عملی کلاس':'Math · solve & draw'):screen==='tests'?(language==='Urdu'?'آواز سے ٹیسٹ کریں':'Voice lesson tests'):'Settings'}</Text>
</>}
  {!!grade && screen!=='welcome' && screen!=='tests' && screen!=='math' && <Text style={s.muted}>Class {grade} · {subject} {chapter?`· Chapter ${chapter.id}`:book?'· Whole book':''}</Text>}
  {screen==='welcome'&&<Home base={base} ready={storageReady} onSettings={openSettings} onStart={()=>setScreen('grade')} onSubject={(chosen,level)=>{setGrade(level);setSubject(chosen);setBook(undefined);setChapter(undefined);setError('');setScreen('book');}}/>}
  {screen==='welcome'&&<Button title={language==='Urdu'?'Math · سوال حل کریں':'Math · Solve & draw'} onPress={()=>{setError('');setScreen('math');}}/>}
  {screen==='welcome'&&<Button title={language==='Urdu'?'تمام subjects کا voice test':'Test voice lessons'} onPress={()=>{setError('');setScreen('tests');}}/>}
  {screen==='tests'&&<VoiceTests language={language} busy={busy} onTest={openVoiceTest}/>}
  {screen==='math'&&<MathLab narrationPlaying={speechState==='Playing'&&((language==='Urdu'||englishCloud.current)?voicePlayback.playing:true)} language={language} request={api} onNarrate={mathNarration} onStop={()=>{endConversation();voiceTextOnly.current=false;setTextLesson(false);}}/>}
  {screen==='settings' && <><View style={s.card}><Text style={s.question}>Tutor language</Text><Text style={s.muted}>Choose how your tutor replies. Saved on this phone.</Text>{['English','Urdu','Roman Urdu'].map(l=><Pressable key={l} accessibilityRole="radio" accessibilityState={{checked:language===l}} accessibilityLabel={l} style={[s.languageOption,language===l&&s.languageSelected]} onPress={()=>chooseLanguage(l)}><Text style={s.body}>{l}</Text><Text style={s.question}>{language===l?'✓':'○'}</Text></Pressable>)}</View><Text style={s.body}>Server Connection Settings</Text><Text style={s.muted}>Start start_server.bat on your laptop, then enter its displayed URL. Use the same trusted Wi-Fi.</Text><TextInput accessibilityLabel="Server URL" placeholder="http://192.168.1.5:8000" style={s.input} value={serverDraft} onChangeText={setServerDraft} autoCapitalize="none" autoCorrect={false} keyboardType="url"/><Text accessibilityLiveRegion="polite" style={s.muted}>{connection}</Text><Button title="Test connection and save" disabled={busy} onPress={connectServer}/><Button title="Reconnect saved server" disabled={busy||!base} onPress={async()=>{setBusy(true);setError('');try{const health=await api('/health');if(health.status!=='ok')throw new Error('Unexpected health response');}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}/><Text style={s.muted}>The address is stored only on this device. Transcription sends recorded audio through your laptop to Groq. Device speech output requires an installed compatible voice.</Text></>}
  {busy && <ActivityIndicator accessibilityLabel="Loading"/>}
  {!!voiceIssue&&<View style={s.card}><Text accessibilityRole="alert" style={s.body}>{voiceIssue}</Text><Button title={language==='Urdu'?'آواز دوبارہ چلائیں':'Retry voice'} onPress={retryFailedVoice}/><Button title={language==='Urdu'?'ابھی لکھا ہوا جواب پڑھیں':'Continue without voice'} onPress={continueTextLesson}/></View>}
  {textLesson&&<Text style={s.muted}>{language==='Urdu'?'ابھی لکھا ہوا جواب اور پورا خاکہ دیکھیں۔ دوبارہ چلانے پر آواز کی پھر کوشش ہوگی۔':'Showing the full answer and drawing. Replay to try voice again.'}</Text>}
  {!!error && <View style={s.card}><Text accessibilityRole="alert" style={s.error}>{error}</Text><Button title="Server settings" onPress={()=>{setError('');setScreen('settings');}}/></View>}
  {screen==='chapter'&&<View style={s.studyCard}><Text style={s.voiceEyebrow}>THE WHOLE TEXTBOOK</Text><Text style={s.voiceTitle}>A question can come from anywhere.</Text><Text style={s.voiceHint}>Talk about any topic in {subject}. Your tutor searches this book and shows the source page.</Text><Button title="Talk about the whole book" disabled={!book?.chunk_count} onPress={()=>{setChapter(undefined);setAnswers([]);setScreen('chat');}}/></View>}
  {screen==='chapter'&&<Text style={s.question}>Or focus on a chapter</Text>}
  {['grade','subject','book','chapter'].includes(screen) && <>{items.map(item=>{
   const label=typeof item==='object'?('page_start' in item?`Chapter ${item.id}${item.chapter_title?' · '+item.chapter_title:''} · PDF pp. ${item.page_start}–${item.page_end}`:'title' in item?`${item.title.replace(/\.pdf$/i,'')} · ${item.chunk_count ? 'Ready to talk' : 'Preparing textbook'}`:'Unavailable item'):String(item);
   return <View style={s.card} key={typeof item==='object'?item.id:item}><Button title={label} disabled={screen==='book'&&typeof item==='object'&&'title' in item&&!item.chunk_count} onPress={()=>{
    setError('');if(screen==='grade'){setGrade(item as number);setSubject('');setBook(undefined);setChapter(undefined);setScreen('subject');}
    if(screen==='subject'){setSubject(item as string);setBook(undefined);setChapter(undefined);setScreen('book');}
    if(screen==='book'){setBook(item as Book);setChapter(undefined);setScreen('chapter');}
    if(screen==='chapter'){setChapter(item as Chapter);setAnswers([]);setScreen('chat');}
   }}/></View>;
  })}{!busy&&!error&&!items.length&&<Text style={s.body}>No indexed content yet. Ask the maintainer to run ingestion.</Text>}</>}
  {screen==='chat'&&<>

   {currentWorkflow&&<><View style={s.top}><Text accessibilityLiveRegion="polite" style={s.question}>{speechState==='Preparing voice'?(language==='Urdu'?'آواز تیار ہو رہی ہے…':'Preparing voice…'):voicePhase}</Text><Button title={voiceActive?'End conversation':'Talk again'} onPress={toggleConversation}/></View><Workflow highlightTargets={highlightTargets} stage={lessonStage} data={currentWorkflow} urdu={language==='Urdu'} session={lessonSession} enabled={lessonActive} narrationPlaying={speechState==='Playing'&&((language==='Urdu'||englishCloud.current)?voicePlayback.playing:true)} onStep={index=>explainStep(currentWorkflow,index,lessonSession)} onComplete={()=>completeLesson(answers[answers.length-1].result.answer,lessonSession,currentWorkflow)} onReplay={replayLesson} onReadStep={index=>readTextAloud(currentWorkflow.steps[index].explanation??currentWorkflow.steps[index].detail)}/></>}
   {answers.length>0&&answers[answers.length-1].result.graph&&!lessonActive&&<MathPlot graph={answers[answers.length-1].result.graph!} session={lessonSession} language={language}/>}
   {!currentWorkflow&&<View style={s.voicePanel}>
    <Text style={s.voiceEyebrow}>YOUR VOICE CLASSROOM</Text>
    <Text accessibilityLiveRegion="polite" style={s.voiceTitle}>{voicePhase==='Ready'?'Ask anything from your book':voicePhase==='Listening'?'I’m listening…':voicePhase==='Understanding'?'Understanding your question…':voicePhase==='Thinking'?'Finding your textbook answer…':'Speaking · you can interrupt'}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={voiceActive?'End voice conversation':'Start voice conversation'} onPress={toggleConversation} style={[s.mic,voiceActive&&s.micActive]}><Text style={s.micIcon}>{voiceActive?'■':'●'}</Text><Text style={s.micText}>{voiceActive?'End conversation':'Tap to talk'}</Text></Pressable>
    <Text style={s.voiceHint}>{voiceActive?'Pause briefly for your answer. Speak again to interrupt a reply.':'One tap starts your conversation. Ask naturally and hear your answer.'}</Text>
    <View style={s.wave}>{[14,26,38,20,46,30,18].map((height,i)=><View key={i} style={[s.waveBar,{height:voiceActive?height:8}]}/>)}</View>
   </View>}
   <View style={s.responseActions}><Pressable accessibilityRole="button" accessibilityLabel={showText?'Hide response text':'Show response text'} onPress={()=>setShowText(x=>!x)} style={s.textToggle}><Text style={s.actionText}>{showText?'Hide text':'Text response'}</Text></Pressable>{voicePhase==='Speaking'&&<Pressable accessibilityRole="button" onPress={interruptReply} style={s.textToggle}><Text style={s.actionText}>Interrupt reply</Text></Pressable>}</View>
   <Button title={language==='Urdu'?`${subject} کا voice test`:`Test ${subject} voice`} disabled={busy||voiceActive} onPress={askRecordedDemo}/>
   {recordedDemo.current&&<Button title={language==='Urdu'?'دوسرے subject کا ٹیسٹ':'Test another subject'} onPress={()=>{pendingDemo.current=false;endConversation();setBusy(false);setError('');setScreen('tests');}}/>}
   {recordedDemo.current&&<Text style={s.muted}>{language==='Urdu'?'ریکارڈ کیا ہوا سوال؛ کتاب سے جواب، خاکہ اور آواز کی وضاحت ابھی تیار ہوتی ہے۔ مائیک بند ہے۔':'Recorded question; transcription, textbook answer, drawing and voice are live. The microphone stays off.'}</Text>}
   {showText&&<View style={s.card}><Text style={s.question}>Conversation</Text>{answers.length>0&&<Button title={language==='Urdu'?'پورا جواب سنیں':'Read full answer'} disabled={busy} onPress={()=>readTextAloud(answers[answers.length-1].result.answer)}/>}{answers.length?answers.slice(-3).map((a,i)=><View key={i} style={{gap:8}}><Text style={s.question}>{a.question}</Text><Text selectable style={[s.body,language==='Urdu'&&{textAlign:'right',writingDirection:'rtl'}]}>{plainText(a.result.answer)}</Text></View>):<Text style={s.muted}>Your question and the tutor’s answer will appear here.</Text>}</View>}
   <Text style={s.muted}>Audio is sent through your laptop to Groq. Tap End conversation to stop the microphone.</Text>
   {answers.length>0&&<View style={s.card}><Text style={s.question}>{answers[answers.length-1].result.mode==='local_math'?(language==='Urdu'?'حساب سے نکالا ہوا جواب':'Worked calculation'):'Last answer · textbook sources'}</Text>{answers[answers.length-1].result.notice&&<Text style={s.muted}>{answers[answers.length-1].result.notice}</Text>}{answers[answers.length-1].result.citations.map(c=><View key={c.id}><Text style={s.muted}>{c.title} · PDF page {c.page}</Text><Button title="Open source page" onPress={()=>Linking.openURL(c.source_url.startsWith('/')?base+c.source_url:c.source_url).catch(()=>setError('Cannot open source'))}/></View>)}</View>}

  </>}
  {screen!=='welcome'&&<Button title="Back" onPress={()=>{setError('');setScreen(previous[screen]);}}/>}
 </ScrollView>{screen==='chat'&&!recordedDemo.current&&<Pressable accessibilityRole="button" accessibilityLabel={micEnabled?'Turn microphone off':'Turn microphone on'} accessibilityState={{disabled:micSwitching}} disabled={micSwitching} onPress={toggleMicrophone} style={{position:'absolute',right:18,bottom:18,paddingHorizontal:22,paddingVertical:14,borderRadius:24,backgroundColor:micEnabled?'#bcebd6':'#dae7f5',borderWidth:1,borderColor:'#7fae9d',elevation:5}}><Text style={{color:'#153d58',fontWeight:'800',fontSize:16}}>{language==='Urdu'?(micEnabled?'● مائیک چالو':'○ مائیک بند'):(micEnabled?'● Mic on':'○ Mic off')}</Text></Pressable>}</SafeAreaView>;
}
const s=StyleSheet.create({responseActions:{flexDirection:'row',gap:12},textToggle:{flex:1,backgroundColor:'white',borderRadius:16,padding:16,borderWidth:1,borderColor:'#cee1e9'},action:{backgroundColor:'#e4f0f5',borderRadius:16,paddingVertical:15,paddingHorizontal:18,minHeight:50,justifyContent:'center',borderWidth:1,borderColor:'#cee1e9'},actionText:{color:'#153d58',fontSize:16,fontWeight:'700',textAlign:'center'},actionDisabled:{backgroundColor:'#edf0f2',borderColor:'#e3e7ea'},actionTextDisabled:{color:'#88949e'},actionPressed:{opacity:0.7},languageOption:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',padding:16,borderRadius:14,borderWidth:1,borderColor:'#dde7ee'},languageSelected:{backgroundColor:'#e5f7f0',borderColor:'#48ad8e'},studyCard:{backgroundColor:'#102d50',borderRadius:24,padding:24,gap:18},voicePanel:{backgroundColor:'#102d50',borderRadius:28,padding:28,alignItems:'center',gap:24},voiceEyebrow:{color:'#82d9ce',fontSize:11,fontWeight:'800',letterSpacing:2},voiceTitle:{color:'white',fontSize:25,lineHeight:34,fontWeight:'700',textAlign:'center'},mic:{width:172,height:172,borderRadius:86,backgroundColor:'#64e0c1',alignItems:'center',justifyContent:'center',gap:8,borderWidth:8,borderColor:'#244e68'},micActive:{backgroundColor:'#ffbda7'},micIcon:{fontSize:40,color:'#102d50'},micText:{fontSize:14,fontWeight:'800',color:'#102d50'},voiceHint:{color:'#c4d5e8',textAlign:'center',fontSize:15,lineHeight:23},wave:{flexDirection:'row',alignItems:'center',gap:6,height:48},waveBar:{width:5,borderRadius:4,backgroundColor:'#64e0c1'},root:{flex:1,backgroundColor:'#eef3fa'},content:{padding:24,gap:18,paddingBottom:140},top:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},brand:{fontSize:12,fontWeight:'800',color:'#166659'},heading:{fontSize:32,lineHeight:39,fontWeight:'700',color:'#163b35'},body:{fontSize:16,lineHeight:25,color:'#253f3b'},muted:{color:'#536d67',fontSize:14,lineHeight:22},card:{backgroundColor:'white',borderRadius:18,padding:18,gap:12},input:{backgroundColor:'white',borderWidth:1,borderColor:'#87aaa0',borderRadius:12,padding:16,fontSize:17,minHeight:58},question:{fontSize:18,fontWeight:'700',color:'#166659'},error:{color:'#a72c2c'}});
