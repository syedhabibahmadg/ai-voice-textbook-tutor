import {Motion,MotionProvider,Signal} from './Motion';
import {ClassArt} from './ClassArt';
import {SubjectArt} from './SubjectArt';
import {mathSpeech,mathStepText} from './mathSpeech';
import {SafeAreaProvider,SafeAreaView,initialWindowMetrics} from 'react-native-safe-area-context';
import {theme,Icon,ActionButton,StatusPill,subjectColors} from './ui';
import VoiceTests from './VoiceTests';
import MathLab from './MathLab';
import MathPlot,{Graph} from './MathPlot';
import Home from './Home';
import * as FileSystem from 'expo-file-system/legacy';
import Workflow,{WorkflowData,LessonStage} from './Workflow';
import {StatusBar} from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Linking, Platform, Pressable, useWindowDimensions, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorderState, useAudioRecorder, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as Speech from 'expo-speech';
import { voiceActivity } from './voiceActivity';
import { narrationChunks,plainText,lessonIntroduction,lessonConclusion } from './narration';
import { retryVoice } from './voiceRetry';
import { prepareDemo } from './requestPolicy';
import {AudioQueue} from './audioQueue';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeServer, requestServer, transcribeAudio } from './server';
function Button({title,onPress,disabled=false}:{title:string;onPress:()=>void;disabled?:boolean}) {
 return <ActionButton title={title} onPress={onPress} disabled={disabled} secondary/>;
}
type Book = { id: string; title: string; status: string; chunk_count?: number };
type Chapter = { chapter_title?:string; id: string; page_start: number; page_end: number };
type Citation = { id: string; title: string; page: number; source_url: string };
type Answer = { result?:string; verified?:boolean; graph?:Graph|null;notice?:string;workflow?:WorkflowData|null; answer: string; grounded: boolean; citations: Citation[]; provider:string; model?:string; mode:string };
type Screen = 'welcome' | 'grade' | 'subject' | 'book' | 'chapter' | 'chat' | 'settings' | 'math' | 'tests';
export default function App(){return <SafeAreaProvider initialMetrics={initialWindowMetrics}><MotionProvider><TutorApp/></MotionProvider></SafeAreaProvider>;}
function TutorApp() {
 const {width:viewportWidth}=useWindowDimensions();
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
 const introDrawing=useRef<((ok:boolean)=>void)|null>(null);
 const [introFinishing,setIntroFinishing]=useState(false);
 const replayStarting=useRef(false);
 const recordedDemo=useRef(false);
 const pendingDemo=useRef(false);
 const bookLookup=useRef<AbortController|null>(null);
 const playbackOnly=useRef(false);
 const preparedAudio=useRef(new AudioQueue<{audio_url:string}>());
 const englishCloud=useRef(false),deviceEnglish=useRef<boolean|null>(null);
 const [storageReady, setStorageReady] = useState(false);
 useEffect(() => {
  AsyncStorage.multiGet(['tutor.server.v1','tutor.language.v1']).then(values => {
   const saved=values[0][1];const preferred=values[1][1];
   if(preferred&&['English','Urdu','Roman Urdu'].includes(preferred))setLanguage(preferred);
   if(saved)try { const url=normalizeServer(saved); setBase(url); setServerDraft(url); } catch { setServerDraft(''); }
  }).catch(() => setError('Could not load saved server settings. Please save the address again.')).finally(()=>setStorageReady(true));
 }, []);
 const [screen, showScreen] = useState<Screen>('welcome');
 const [chapterSearch,setChapterSearch]=useState('');
 const initialSetup=useRef(false);
 const [homeGrade,setHomeGrade]=useState(11);
 const routeStack=useRef<Screen[]>(['welcome']);
 function setScreen(next:Screen){
  const stack=routeStack.current;
  if(next===stack[stack.length-1])return;
  bookLookup.current?.abort();
  const existing=stack.indexOf(next);
  if(existing>=0)stack.length=existing+1;
  else if(next==='math'||next==='tests')routeStack.current=stack.length===1?['welcome',next]:['welcome','grade',next];
  else stack.push(next);
  showScreen(next);
 }
 function goBack(){
  const stack=routeStack.current;
  if(stack.length===1)return false;
  bookLookup.current?.abort();pendingDemo.current=false;initialSetup.current=false;
  setError('');
  stack.pop();
  showScreen(stack[stack.length-1]);
  return true;
 }
 useEffect(()=>{
  if(Platform.OS!=='android')return;
  const subscription=BackHandler?.addEventListener('hardwareBackPress',goBack);
  return()=>subscription?.remove();
 },[]);
 const scroll=useRef<ScrollView>(null);
 useEffect(()=>{scroll.current?.scrollTo({y:0,animated:false});},[screen]);
 function openSettings(){setScreen('settings');}
 const [grade, setGrade] = useState<number>(); const [subject, setSubject] = useState('');
 const [book, setBook] = useState<Book>(); const [chapter, setChapter] = useState<Chapter>();
 useEffect(()=>setChapterSearch(''),[book?.id]);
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
 function stopLesson(){introDrawing.current?.(false);introDrawing.current=null;setIntroFinishing(false);setHighlightTargets([]);setLessonStage('idle');lessonEpoch.current++;setLessonActive(false);preparedAudio.current.clear();stopNarration();}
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
   if(initialSetup.current){initialSetup.current=false;routeStack.current=['welcome'];setScreen('grade');}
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
 async function chooseSubject(chosen:string,level=grade){
  bookLookup.current?.abort();
  const controller=new AbortController();bookLookup.current=controller;
  setError('');setBusy(true);
  try{
   const list:Book[]=await api('/api/v1/textbooks?grade='+level+'&subject='+encodeURIComponent(chosen),undefined,controller.signal);
   if(controller.signal.aborted)return;
   if(!Array.isArray(list)||!list.length)throw new Error('No textbook is available for this subject.');
   setGrade(level);setSubject(chosen);setChapter(undefined);setAnswers([]);setItems([]);
   const ready=list.filter(b=>b.chunk_count);
   if(ready.length===1){setBook(ready[0]);setScreen('chapter');}
   else{setBook(undefined);setScreen('book');}
  }catch(e){if(!controller.signal.aborted)setError((e as Error).message);}
  finally{if(bookLookup.current===controller){bookLookup.current=null;setBusy(false);}}
 }
 useEffect(() => {
  let active = true;
  const paths:Partial<Record<Screen,string>> = {grade:'/api/v1/grades',subject:`/api/v1/subjects?grade=${grade}`,book:`/api/v1/textbooks?grade=${grade}&subject=${encodeURIComponent(subject)}`,chapter:`/api/v1/chapters?textbook=${book?.id}`};
  if (paths[screen]) {setBusy(true);setError('');setItems([]); api(paths[screen]!).then(x=>{if(!Array.isArray(x))throw new Error('Unexpected catalog response. Check the server URL and logs.');if(!active)return;
   if(screen==='book'){
    const available=x.filter((item:Book)=>item.chunk_count);
    if(available.length===1&&routeStack.current[routeStack.current.length-1]==='book'){
     routeStack.current.pop();
     setBook(available[0]);setChapter(undefined);setItems([]);setScreen('chapter');return;
    }
    if(!x.length)setError('No textbook is available for this subject.');
   }
   setItems(x);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setBusy(false);});}
  return ()=>{active=false;};
 }, [screen,base,grade,subject,book?.id]);
 async function startListening(mode: 'Listening'|'Speaking'='Listening'){
  if(!voice.current.active||voice.current.processing)return;
  if(mode==='Speaking'){voice.current.monitor=false;setVoicePhase('Speaking');return;}
  if(recordedDemo.current||playbackOnly.current||!micWanted.current){setVoicePhase('Ready');return;}
  const epoch=voice.current.epoch;
  try{
   if(!voice.current.active||epoch!==voice.current.epoch)return;
   await setAudioModeAsync({allowsRecording:true,playsInSilentMode:true,interruptionMode:'mixWithOthers'});
   await recorder.prepareToRecordAsync();
   if(!voice.current.active||epoch!==voice.current.epoch)return;
   recorder.record();voice.current.started=Date.now();voice.current.utteranceAt=Date.now();voice.current.lastSound=Date.now();voice.current.heard=false;voice.current.trimStart=0;voice.current.bargeSamples=0;voice.current.monitor=false;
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
 function mathAudioText(text:string){return screen==='math'||/^(math|mathematics)$/i.test(subject)?mathSpeech(text,language):text;}
 function voiceClip(text:string,consume=true){
  text=mathAudioText(text);
  const responseLanguage=language==='Urdu'?'Urdu':'English';
  return preparedAudio.current.get(base+'\n'+responseLanguage+'\n'+text,signal=>retryVoice(()=>requestServer(base,'/api/v1/speech/synthesize',{text,language:responseLanguage},signal),signal),consume);
 }
 function prepareStep(workflow:WorkflowData,index:number){
  if((language!=='Urdu'&&!englishCloud.current)||voiceTextOnly.current)return;
  const step=workflow.steps[index];if(!step)return;
  const text=narrationChunks(/^(math|mathematics)$/i.test(workflow.subject??'')?mathStepText(step):step.cues?.[0]?.text??step.explanation??`${step.label}. ${step.detail}`)[0];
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
  text=mathAudioText(text);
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
  const intro=workflow?(workflow.introduction?.trim()||workflow.title):'';
  const introFinished=intro?new Promise<boolean>(resolve=>{introDrawing.current=resolve;}):Promise.resolve(true);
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
   if(intro){
    if(!await narrate(intro))return;
    // Keep the pen running if speech finishes before the illustration.
    setIntroFinishing(true);
    if(!await introFinished)return;
    introDrawing.current=null;setIntroFinishing(false);
   }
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
  // Narrate the complete teaching section, not a possibly abbreviated visual cue.
  const cues=[{text:/^(math|mathematics)$/i.test(workflow.subject??'')?mathStepText(step):step.explanation??`${step.label}. ${step.detail}`,targets:step.cues?.flatMap(cue=>cue.targets)??[]}];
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
   uri=await prepareDemo(()=>requestServer(base,'/health',undefined,signal),async()=>{
   if(Platform.OS!=='web'){
    if(!FileSystem.cacheDirectory)throw new Error('Audio cache is unavailable.');
    const download=await FileSystem.downloadAsync(uri,FileSystem.cacheDirectory+`tutor-demo-${grade}-${subject}-${sampleLanguage}.mp3`);
    if(download.status!==200)throw new Error(`Sample download failed (${download.status}).`);
    return download.uri;
   }
   return uri;
   },signal);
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
 const matchChapter=(item:Chapter)=>('chapter '+item.id+' '+(item.chapter_title??'')).toLowerCase().includes(chapterSearch.trim().toLowerCase());
 const latestMath=answers[answers.length-1]?.result;
 const currentWorkflow=React.useMemo(()=>{const value=answers.length?answers[answers.length-1].result.workflow:null;return value?{...value,subject:value.subject??subject}:null;},[answers,subject]);
 return <SafeAreaView style={s.root}><StatusBar style="dark"/>
 {screen!=='welcome'&&<View style={[s.top,{paddingHorizontal:viewportWidth<360?16:24}]}>
  <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} style={({pressed})=>[s.backButton,pressed&&{opacity:.72}]}>
   <Icon name="back" size={20} color="white"/><Text style={s.backLabel}>{language==='Urdu'?'واپس':language==='Roman Urdu'?'Wapas':'Back'}</Text>
  </Pressable>
  <Text numberOfLines={1} style={s.brand}>Tutor Studio</Text>
  {screen==='settings'?<View style={{width:48}}/>:<Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={openSettings} style={s.iconButton}><Icon name="settings"/></Pressable>}
 </View>}
 <Motion token={screen} style={{flex:1}}><ScrollView ref={scroll} contentContainerStyle={[s.content,{paddingHorizontal:viewportWidth<360?16:24,paddingTop:screen==='welcome'?16:12,flexGrow:1}]} keyboardShouldPersistTaps="handled">
  {screen!=='welcome'&&<>
  {screen==='subject'&&<Text style={s.kicker}>CLASS {grade}   /   TEXTBOOKS</Text>}
  {screen==='chat'&&<StatusPill label={aiLabel} online={aiLabel.includes('Connected')||aiLabel.includes('available')}/>}
  <Text style={s.heading}>{screen==='chat'?'Voice tutor':screen==='chapter'?subject:screen==='grade'?'Choose your class':screen==='subject'?'Explore subjects':screen==='book'?(items.some(i=>typeof i==='object'&&'title' in i)?'Your textbooks':subject):screen==='math'?(language==='Urdu'?'حساب کی عملی کلاس':'Math lab'):screen==='tests'?(language==='Urdu'?'آواز سے ٹیسٹ کریں':'Voice tests'):'Settings'}</Text>
</>}
  {!!grade && ['book','chat'].includes(screen) && <Text style={s.muted}>Class {grade} · {subject} {screen==='chat'&&chapter?`· Chapter ${chapter.id}`:book?'· Whole book':''}</Text>}
  {screen==='welcome'&&<Home ready={storageReady} base={base} busy={busy} error={error} language={language}
   grade={homeGrade} onGrade={level=>{setError('');setHomeGrade(level);}}
   onSubject={chooseSubject} onSettings={()=>{setError('');openSettings();}}
   onTests={()=>{setError('');setScreen(base?'tests':'settings');}} onStart={()=>{setError('');initialSetup.current=!base;setScreen(base?'grade':'settings');}}/>}
  {screen==='tests'&&<VoiceTests language={language} busy={busy} onTest={openVoiceTest}/>}
  {screen==='math'&&<MathLab onFocusBoard={()=>scroll.current?.scrollTo({y:0,animated:true})} narrationPlaying={speechState==='Playing'&&((language==='Urdu'||englishCloud.current)?voicePlayback.playing:true)} language={language} request={api} onNarrate={mathNarration} onStop={()=>{endConversation();voiceTextOnly.current=false;setTextLesson(false);}}/>}
  {screen==='settings' && <><Motion effect="rise" style={s.card}><View style={s.headerBack}><Icon name="text"/><Text style={s.question}>Tutor language</Text></View><Text style={s.muted}>Choose the language for your next answer.</Text>{['English','Urdu','Roman Urdu'].map(l=><Pressable key={l} accessibilityRole="radio" accessibilityState={{checked:language===l}} accessibilityLabel={l} style={[s.languageOption,language===l&&s.languageSelected]} onPress={()=>chooseLanguage(l)}><Text style={[s.body,language===l&&s.link]}>{l==='Urdu'?'اردو  ·  Urdu':l}</Text>
      {language===l?<Motion effect="pop" style={s.checkIcon}><Icon name="check" size={16} color="white"/></Motion>:<View style={s.radio}/>}
    </Pressable>)}</Motion><Motion delay={65} effect="rise" style={s.card}><View style={s.headerBack}><Icon name="settings"/><Text style={s.question}>Server connection</Text></View><Text style={s.muted}>Run start_server.bat on your laptop and enter its phone URL. Connect both devices to the same Wi-Fi.</Text><TextInput accessibilityLabel="Server URL" placeholder="http://192.168.1.5:8000" style={s.input} value={serverDraft} onChangeText={setServerDraft} autoCapitalize="none" autoCorrect={false} keyboardType="url"/><StatusPill label={connection} online={connection==='Connected'}/><ActionButton title="Test connection and save"  disabled={busy} onPress={connectServer}/><Button title="Reconnect saved server" disabled={busy||!base} onPress={async()=>{setBusy(true);setError('');try{const health=await api('/health');if(health.status!=='ok')throw new Error('Unexpected health response');}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}/><Text style={s.muted}>The address is stored only on this device. Transcription sends recorded audio through your laptop to Groq. Device speech output requires an installed compatible voice.</Text></Motion></>}
  {busy && screen!=='welcome' && <ActivityIndicator accessibilityLabel="Loading"/>}
  {!!voiceIssue&&<View style={s.card}><Text accessibilityRole="alert" style={s.body}>{voiceIssue}</Text><Button title={language==='Urdu'?'آواز دوبارہ چلائیں':'Retry voice'} onPress={retryFailedVoice}/><Button title={language==='Urdu'?'ابھی لکھا ہوا جواب پڑھیں':'Continue without voice'} onPress={continueTextLesson}/></View>}
  {textLesson&&<Text style={s.muted}>{language==='Urdu'?'ابھی لکھا ہوا جواب اور پورا خاکہ دیکھیں۔ دوبارہ چلانے پر آواز کی پھر کوشش ہوگی۔':'Showing the full answer and drawing. Replay to try voice again.'}</Text>}
  {screen!=='welcome' && !!error && <View style={s.card}><Text accessibilityRole="alert" style={s.error}>{error}</Text><Button title="Server settings" onPress={()=>{setError('');setScreen('settings');}}/></View>}
  {screen==='grade'&&<Text style={s.muted}>Pick a class to see its subjects and textbooks.</Text>}
  {screen==='chapter'&&<Motion effect="rise" style={s.studyCard}>
   <View style={s.inline}><View style={{flex:1,gap:7}}><Text style={s.voiceEyebrow}>CLASS {grade}   /   {items.length} SECTIONS</Text><Text style={[s.voiceTitle,{textAlign:'left'}]}>Ask the whole book</Text></View><View style={s.whiteIcon}><SubjectArt name={subject}/></View></View>
   <Text style={[s.voiceHint,{textAlign:'left'}]}>Ask about any topic in {subject} and see the page behind the answer.</Text>
   <ActionButton secondary title="Talk about the whole book"  disabled={!book?.chunk_count} onPress={()=>{setChapter(undefined);setAnswers([]);setScreen('chat');}}/></Motion>}
  {screen==='chapter'&&<>
    <Text style={s.section}>Explore chapters</Text>
    <View style={s.searchBox}><Icon name="search" color={theme.muted} size={19}/>
     <TextInput accessibilityLabel="Search chapters" value={chapterSearch} placeholder="Chapter name or number" placeholderTextColor={theme.muted} autoCorrect={false} onChangeText={setChapterSearch} style={{flex:1,minHeight:48,color:theme.ink,fontSize:15}}/>
     {!!chapterSearch&&<Pressable accessibilityRole="button" accessibilityLabel="Clear chapters" onPress={()=>setChapterSearch('')} style={{minHeight:44,justifyContent:'center'}}><Text style={s.link}>Clear</Text></Pressable>}
    </View>
   </>}
  {['grade','subject','book','chapter'].includes(screen) && <>{items.filter(item=>screen==='grade'?typeof item==='number'||(typeof item==='string'&&/^\d+$/.test(item)):screen==='subject'?typeof item==='string':screen==='book'?typeof item==='object'&&'title' in item:typeof item==='object'&&'page_start' in item&&matchChapter(item)).map((item,index)=>{
   const label=typeof item==='object'?('page_start' in item?`Chapter ${item.id}${item.chapter_title?' · '+item.chapter_title:''} · PDF pp. ${item.page_start}–${item.page_end}`:'title' in item?`${item.title.replace(/\.pdf$/i,'')} · ${item.chunk_count ? 'Ready to talk' : 'Preparing textbook'}`:'Unavailable item'):String(item);
   const isChapter=screen==='chapter',isBook=screen==='book',disabled=(screen==='subject'&&busy)||isBook&&typeof item==='object'&&'title' in item&&!item.chunk_count;
   const title=isChapter?(item as Chapter).chapter_title||`Chapter ${(item as Chapter).id}`:isBook?(item as Book).title.replace(/\.pdf$/i,''):screen==='grade'?`Class ${item}`:String(item);
   const subtitle=isChapter?`Chapter ${(item as Chapter).id} · PDF pp. ${(item as Chapter).page_start}–${(item as Chapter).page_end}`:isBook?disabled?'Preparing textbook':'Ready to explore':screen==='grade'?'Explore your textbooks':'Explore chapters or the whole book';
   const isClass=screen==='grade',isSubject=screen==='subject',senior=Number(item)===12;
   return <Motion effect="rise" key={typeof item==='object'?item.id:item} delay={index<8?index*35:0}>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:!!disabled}} disabled={!!disabled} style={({pressed})=>[s.catalogCard,isClass&&[s.gradeCard,{backgroundColor:senior?'#35345F':theme.ink}],isSubject&&{backgroundColor:subjectColors[title]||theme.soft,borderWidth:0},disabled&&{opacity:.5},pressed&&s.pressed]} key={typeof item==='object'?item.id:item} onPress={()=>{
    setError('');if(screen==='grade'){setGrade(Number(item));setHomeGrade(Number(item));setSubject('');setBook(undefined);setChapter(undefined);setItems([]);setScreen('subject');}
    if(screen==='subject')void chooseSubject(String(item));
    if(screen==='book'){setBook(item as Book);setChapter(undefined);setScreen('chapter');}
    if(screen==='chapter'){setChapter(item as Chapter);setAnswers([]);setScreen('chat');}
   }}>
    {isClass?<><View style={{flex:1,gap:10}}>
     <Text style={[s.voiceEyebrow,{color:senior?'#E1D2FF':theme.lime}]}>TEXTBOOKS</Text>
     <Text style={{fontWeight:'800',fontSize:viewportWidth<360?23:28,color:'white'}}>{title}</Text>
     <View style={s.inline}><Text style={{color:'white',fontSize:14,fontWeight:'600',flexShrink:1}}>View subjects</Text><Icon name="arrow" color="white" size={17}/></View>
    </View><ClassArt senior={senior}/></>:<>
     {isSubject?<SubjectArt name={title}/>:<View style={[s.catalogIcon,{backgroundColor:subjectColors[subject]||theme.soft}]}>{isChapter?<Text style={s.question}>{(item as Chapter).id}</Text>:<Icon name="book"/>}</View>}
     <View style={{flex:1,gap:4}}><Text style={s.catalogTitle}>{title}</Text>{!isSubject&&<Text style={s.meta}>{subtitle}</Text>}</View><Icon name="arrow" size={19}/>
    </>}
   </Pressable></Motion>;
  })}{screen==='chapter'&&!!chapterSearch&&!!items.length&&!items.some(i=>typeof i==='object'&&'page_start' in i&&matchChapter(i))&&<Text style={s.muted}>No matching chapters. Try a topic or chapter number.</Text>}{!busy&&!error&&!items.length&&<Text style={s.body}>No indexed content yet. Ask the maintainer to run ingestion.</Text>}</>}
  {screen==='chat'&&<>

   {lessonStage==='complete'&&latestMath?.mode==='local_math'&&!!latestMath.result&&<View style={[s.card,{backgroundColor:'#E5F4E8'}]} accessibilityLiveRegion="polite">
    <Text style={s.question}>{language==='Urdu'?'حساب کا جواب':language==='Roman Urdu'?'Hisaab ka jawab':'Calculated answer'}</Text>
    <Text selectable style={[s.heading,{writingDirection:'ltr'}]}>{latestMath.result}</Text>
   </View>}
   {currentWorkflow&&<><View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:10}}><View style={s.inline}><Signal active={speechState==='Playing'||recording} color={theme.primary} level={recording?recorderState.metering:undefined}/><Text accessibilityLiveRegion="polite" style={s.question}>{speechState==='Preparing voice'?(language==='Urdu'?'آواز تیار ہو رہی ہے…':'Preparing voice…'):voicePhase}</Text></View><Button title={voiceActive?'End conversation':'Talk again'} onPress={toggleConversation}/></View><Workflow onIntroComplete={()=>introDrawing.current?.(true)} introTextOnly={textLesson||introFinishing} highlightTargets={highlightTargets} stage={lessonStage} data={currentWorkflow} urdu={language==='Urdu'} session={lessonSession} enabled={lessonActive} narrationPlaying={speechState==='Playing'&&((language==='Urdu'||englishCloud.current)?voicePlayback.playing:true)} onStep={index=>explainStep(currentWorkflow,index,lessonSession)} onComplete={()=>completeLesson(answers[answers.length-1].result.answer,lessonSession,currentWorkflow)} onReplay={replayLesson} onReadStep={index=>readTextAloud(currentWorkflow.steps[index].explanation??currentWorkflow.steps[index].detail)}/></>}
   {answers.length>0&&answers[answers.length-1].result.graph&&lessonStage==='complete'&&<MathPlot graph={answers[answers.length-1].result.graph!} session={lessonSession} language={language}/>}
   {!currentWorkflow&&<View style={s.voicePanel}>
    <Text style={s.voiceEyebrow}>YOUR VOICE CLASSROOM</Text>
    <Text accessibilityLiveRegion="polite" style={s.voiceTitle}>{voicePhase==='Ready'?'Ask anything from your book':voicePhase==='Listening'?'I’m listening…':voicePhase==='Understanding'?'Understanding your question…':voicePhase==='Thinking'?'Finding your textbook answer…':'Speaking · listening resumes after the answer'}</Text>
    <Motion key={voicePhase} effect={recording?'pulse':'pop'}><Pressable accessibilityRole="button" accessibilityLabel={voiceActive?'End voice conversation':'Start voice conversation'} onPress={toggleConversation} style={[s.mic,voiceActive&&s.micActive]}><Icon name={voiceActive?'stop':'mic'} size={40}/><Text style={s.micText}>{voiceActive?'End conversation':'Tap to talk'}</Text></Pressable></Motion>
    <Text style={s.voiceHint}>{voiceActive?'Pause briefly for your answer. Your tutor finishes speaking, then listens again.':'One tap starts your conversation. Ask naturally and hear your answer.'}</Text>
    <Signal active={recording||voicePhase==='Speaking'||speechState==='Playing'} level={recording?recorderState.metering:undefined}/>
   </View>}
   <View style={s.responseActions}><Pressable accessibilityRole="button" accessibilityLabel={showText?'Hide response text':'Show response text'} onPress={()=>setShowText(x=>!x)} style={s.textToggle}><Text style={s.actionText}>{showText?'Hide text':'Text response'}</Text></Pressable>{voicePhase==='Speaking'&&<Pressable accessibilityRole="button" onPress={interruptReply} style={s.textToggle}><Text style={s.actionText}>Interrupt reply</Text></Pressable>}</View>
   <Button title={language==='Urdu'?`${subject} کا voice test`:`Test ${subject} voice`} disabled={busy||voiceActive} onPress={askRecordedDemo}/>
   {recordedDemo.current&&<Button title={language==='Urdu'?'دوسرے subject کا ٹیسٹ':'Test another subject'} onPress={()=>{pendingDemo.current=false;endConversation();setBusy(false);setError('');setScreen('tests');}}/>}
   {recordedDemo.current&&<Text style={s.muted}>{language==='Urdu'?'ریکارڈ کیا ہوا سوال؛ کتاب سے جواب، خاکہ اور آواز کی وضاحت ابھی تیار ہوتی ہے۔ مائیک بند ہے۔':'Recorded question; transcription, textbook answer, drawing and voice are live. The microphone stays off.'}</Text>}
   {showText&&<Motion effect="rise" style={s.card}><Text style={s.question}>Conversation</Text>{answers.length>0&&<Button title={language==='Urdu'?'پورا جواب سنیں':'Read full answer'} disabled={busy} onPress={()=>readTextAloud(answers[answers.length-1].result.answer)}/>}{answers.length?answers.slice(-3).map((a,i)=><View key={i} style={{gap:8}}><Text style={s.question}>{a.question}</Text><Text selectable style={[s.body,language==='Urdu'&&{textAlign:'right',writingDirection:'rtl'}]}>{plainText(a.result.answer)}</Text></View>):<Text style={s.muted}>Your question and the tutor’s answer will appear here.</Text>}</Motion>}
   <Text style={s.muted}>Audio is sent through your laptop to Groq. Tap End conversation to stop the microphone.</Text>
   {answers.length>0&&<View style={s.card}><Text style={s.question}>{answers[answers.length-1].result.mode==='local_math'?(language==='Urdu'?'حساب سے نکالا ہوا جواب':'Worked calculation'):'Last answer · textbook sources'}</Text>{answers[answers.length-1].result.notice&&<Text style={s.muted}>{answers[answers.length-1].result.notice}</Text>}{answers[answers.length-1].result.citations.map(c=><View key={c.id}><Text style={s.muted}>{c.title} · PDF page {c.page}</Text><Button title="Open source page" onPress={()=>Linking.openURL(c.source_url.startsWith('/')?base+c.source_url:c.source_url).catch(()=>setError('Cannot open source'))}/></View>)}</View>}

  </>}
 </ScrollView></Motion>{screen==='chat'&&!recordedDemo.current&&<View style={s.micDock}><Pressable accessibilityRole="button" accessibilityLabel={micEnabled?'Turn microphone off':'Turn microphone on'} accessibilityState={{disabled:micSwitching}} disabled={micSwitching} onPress={toggleMicrophone} style={s.micDockButton}><Icon name="mic" color={micEnabled?theme.primary:theme.muted}/><Text style={s.question}>{language==='Urdu'?(micEnabled?'مائیک چالو':'مائیک بند'):(micEnabled?'Microphone on':'Microphone off')}</Text><Text style={s.muted}>Tap to {micEnabled?'mute':'enable'}</Text></Pressable></View>}
 {screen!=='welcome'&&<View style={s.nav}>{([{screen:'grade',label:'Learn',icon:'book'},{screen:'math',label:'Math lab',icon:'math'},{screen:'tests',label:'Voice tests',icon:'mic'},{screen:'settings',label:'Settings',icon:'settings'}] as const).map(tab=>{const selected=tab.screen==='grade'?['welcome','grade','subject','book','chapter','chat'].includes(screen):screen===tab.screen;return <Pressable key={tab.screen} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{selected}} onPress={()=>{setError('');if(tab.screen==='settings')openSettings();else if(tab.screen==='grade'&&!base)openSettings();else setScreen(tab.screen);}} style={[s.navItem,selected&&s.navSelected]}><Motion effect="pop" token={selected?1:0}><Icon name={tab.icon} color={selected?theme.primary:theme.muted} size={21}/></Motion><Text style={[s.navLabel,selected&&{color:theme.primary,fontWeight:'700'}]}>{tab.label}</Text></Pressable>;})}</View>}
</SafeAreaView>;
}
const s=StyleSheet.create({
 kicker:{fontSize:11,fontWeight:'800',letterSpacing:1.5,color:theme.primary,marginTop:7},
 inline:{flexDirection:'row',gap:8,alignItems:'center'},meta:{fontSize:13,lineHeight:19,color:theme.muted},
 whiteIcon:{backgroundColor:'#ECF6D8',borderRadius:20,padding:6},
 gradeCard:{padding:21,minHeight:166,borderRadius:24,borderWidth:0},
 searchBox:{flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:14,backgroundColor:'white',borderRadius:16,borderWidth:1,borderColor:theme.line},
 link:{fontWeight:'700',fontSize:15,color:theme.primary},section:{fontWeight:'800',color:theme.ink,fontSize:21,marginTop:7},
 pressed:{opacity:.83,transform:[{scale:.98}]},
 checkIcon:{borderRadius:12,width:24,height:24,alignItems:'center',justifyContent:'center',backgroundColor:theme.primary},
 radio:{width:22,height:22,borderRadius:11,borderWidth:1.5,borderColor:'#ADC4BB'},
 headerBack:{flexDirection:'row',alignItems:'center',gap:12,minHeight:48},iconButton:{width:48,height:48,alignItems:'center',justifyContent:'center',backgroundColor:'white',borderRadius:16,borderWidth:1,borderColor:theme.line},catalogCard:{flexDirection:'row',alignItems:'center',gap:13,padding:15,minHeight:78,backgroundColor:'white',borderRadius:21,borderWidth:1,borderColor:theme.line},catalogIcon:{width:44,height:46,borderRadius:17,alignItems:'center',justifyContent:'center'},catalogTitle:{fontSize:17,lineHeight:24,fontWeight:'700',color:theme.ink},nav:{flexDirection:'row',paddingHorizontal:10,paddingVertical:8,gap:4,borderTopWidth:1,borderColor:theme.line,backgroundColor:'white',width:'100%',maxWidth:980,alignSelf:'center'},navItem:{flex:1,minHeight:58,borderRadius:15,alignItems:'center',justifyContent:'center',gap:5},navSelected:{backgroundColor:theme.soft},navLabel:{fontSize:11,color:theme.muted},micDock:{paddingHorizontal:20,paddingVertical:8,backgroundColor:theme.bg,width:'100%',maxWidth:980,alignSelf:'center'},micDockButton:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10,padding:13,borderRadius:18,backgroundColor:'white',borderWidth:1,borderColor:theme.line,flexWrap:'wrap'},responseActions:{flexDirection:'row',gap:12},textToggle:{flex:1,backgroundColor:'white',borderRadius:16,padding:16,borderWidth:1,borderColor:'#cee1e9'},action:{backgroundColor:'#e4f0f5',borderRadius:16,paddingVertical:15,paddingHorizontal:18,minHeight:50,justifyContent:'center',borderWidth:1,borderColor:'#cee1e9'},actionText:{color:'#153d58',fontSize:16,fontWeight:'700',textAlign:'center'},actionDisabled:{backgroundColor:'#edf0f2',borderColor:'#e3e7ea'},actionTextDisabled:{color:'#88949e'},actionPressed:{opacity:0.7},languageOption:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',padding:16,borderRadius:14,borderWidth:1,borderColor:'#dde7ee'},languageSelected:{backgroundColor:'#EAF6EA',borderColor:'#6AB59F'},studyCard:{backgroundColor:theme.ink,borderRadius:24,padding:20,gap:16},voicePanel:{backgroundColor:theme.ink,borderRadius:28,padding:28,alignItems:'center',gap:24},voiceEyebrow:{color:'#B0E4C1',fontSize:11,fontWeight:'800',letterSpacing:1.1},voiceTitle:{color:'white',fontSize:25,lineHeight:34,fontWeight:'700',textAlign:'center'},mic:{width:172,height:172,borderRadius:86,backgroundColor:theme.lime,alignItems:'center',justifyContent:'center',gap:8,borderWidth:8,borderColor:'#396959'},micActive:{backgroundColor:'#ffbda7'},micIcon:{fontSize:40,color:'#102d50'},micText:{fontSize:14,fontWeight:'800',color:'#102d50'},voiceHint:{color:'#c4d5e8',textAlign:'center',fontSize:15,lineHeight:23},wave:{flexDirection:'row',alignItems:'center',gap:6,height:48},waveBar:{width:5,borderRadius:4,backgroundColor:theme.lime},root:{flex:1,backgroundColor:theme.bg},content:{width:'100%',maxWidth:980,alignSelf:'center',padding:24,gap:14,paddingBottom:28},top:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',width:'100%',maxWidth:980,alignSelf:'center',gap:10,paddingVertical:9,borderBottomWidth:1,borderBottomColor:theme.line,backgroundColor:theme.bg},
 backButton:{minHeight:48,flexDirection:'row',gap:7,alignItems:'center',justifyContent:'center',backgroundColor:theme.primary,paddingHorizontal:15,borderRadius:16},
 backLabel:{fontSize:16,lineHeight:24,color:'white',fontWeight:'700'},
 brand:{fontSize:16,flexShrink:1,fontWeight:'800',color:theme.ink},heading:{fontSize:30,lineHeight:38,fontWeight:'800',color:'#163b35'},body:{fontSize:16,lineHeight:25,color:'#253f3b'},muted:{color:'#536d67',fontSize:14,lineHeight:22},card:{backgroundColor:'white',borderRadius:22,padding:20,gap:14,borderWidth:1,borderColor:theme.line},input:{backgroundColor:'white',borderWidth:1,borderColor:'#87aaa0',borderRadius:12,padding:16,fontSize:17,minHeight:58},question:{fontSize:18,fontWeight:'700',color:'#166659'},error:{color:'#a72c2c'}});
