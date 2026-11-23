// App integration: exercise navigation, microphone states and real lesson callbacks.
// Network/native audio are controlled fixtures; this is not a physical-device test.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const mobile=path.resolve(__dirname,'../mobile'),req=Module.createRequire(path.join(mobile,'package.json'));
const React=req('react'),{create,act}=req('react-test-renderer'),ts=req('typescript');
global.IS_REACT_ACT_ENVIRONMENT=true;
const workflow={kind:'flow',title:'Process',steps:[{label:'First',detail:'First explanation',source_id:'1'},{label:'Second',detail:'Second explanation',source_id:'1'}]};
const answer={answer:'The complete answer includes all the details.',workflow,grounded:true,citations:[],provider:'groq',mode:'generated'};
let language='English',meterSetter,statusSetter,spoken=[],synth=[],now=10000;
Date.now=()=>now;
const recorder={isRecording:false,uri:'fixture.wav',id:1,prepareToRecordAsync:async()=>{},record(){this.isRecording=true;},async stop(){this.isRecording=false;}};
const player={pause(){},replace(){},play(){}};
const Speech={stop:async()=>{},getAvailableVoicesAsync:async()=>[{language:'en-US'}],speak:(text,options)=>spoken.push({text,...options})};
const ScrollView=React.forwardRef((props,ref)=>{React.useImperativeHandle(ref,()=>({scrollTo(){}}));return React.createElement('ScrollView',props,props.children);});
const load=Module._load;
Module._load=function(name,parent,isMain){
 if(name==='./Home')return {__esModule:true,default:'Home'};
 if(name==='./Workflow')return {__esModule:true,default:'Workflow'};
 if(name==='react-native')return {View:'View',Text:'Text',Pressable:'Pressable',TextInput:'TextInput',ActivityIndicator:'ActivityIndicator',SafeAreaView:'SafeAreaView',ScrollView,StyleSheet:{create:v=>v},Linking:{openURL:async()=>{}},AppState:{addEventListener:()=>({remove(){}})}};
 if(name==='expo-status-bar')return {StatusBar:'StatusBar'};
 if(name==='expo-speech')return Speech;
 if(name==='expo-audio')return {AudioModule:{requestRecordingPermissionsAsync:async()=>({granted:true})},RecordingPresets:{HIGH_QUALITY:{android:{}}},setAudioModeAsync:async()=>{},useAudioRecorder:()=>recorder,useAudioRecorderState:()=>{const [state,set]=React.useState({metering:-160});meterSetter=set;return state;},useAudioPlayer:()=>player,useAudioPlayerStatus:()=>{const [state,set]=React.useState({didJustFinish:false});statusSetter=set;return state;}};
 if(name==='@react-native-async-storage/async-storage')return {__esModule:true,default:{multiGet:async()=>[['server','http://127.0.0.1:8001'],['language',language]],setItem:async()=>{}}};
 if(name==='./server')return {normalizeServer:v=>v,transcribeAudio:async()=> 'Explain the process',requestServer:async(base,url,body)=>{
  if(url.startsWith('/api/v1/ai/status'))return {};
  if(url.startsWith('/api/v1/textbooks'))return [{id:'book',title:'Computer.pdf',status:'ready',chunk_count:30}];
  if(url.startsWith('/api/v1/chapters'))return [{id:'1',page_start:1,page_end:10}];
  if(url==='/api/v1/chat')return answer;
  if(url==='/api/v1/speech/synthesize'){synth.push(body.text);return {audio_url:'/audio/fixture'};}
  throw new Error('Unexpected fixture URL '+url);
 }};
 return load.call(this,name,parent,isMain);
};
for(const ext of ['.ts','.tsx'])Module._extensions[ext]=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText,file);
const App=require(path.join(mobile,'App.tsx')).default;
const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
async function action(fn){await act(async()=>{await fn();await flush();});}
function press(renderer,label){const button=renderer.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel===label);assert(button,'Missing control '+label);return button.props.onPress();}
async function meter(level,advance){now+=advance;await action(()=>meterSetter({metering:level}));}
async function run(preferred){
 language=preferred;spoken=[];synth=[];recorder.isRecording=false;
 let renderer;await action(()=>{renderer=create(React.createElement(App));});
 await action(()=>renderer.root.findByType('Home').props.onSubject('Computer',11));
 await action(()=>press(renderer,'Computer · Ready to talk'));
 await action(()=>press(renderer,'Talk about the whole book'));
 await action(()=>press(renderer,'Start voice conversation'));
 await meter(-20,1000);await meter(-160,1200);
 let board=renderer.root.findByType('Workflow');assert(board.props.enabled);
 let pending;await action(()=>{pending=board.props.onStep(0);});
 assert.equal(preferred==='Urdu'?synth.at(-1):spoken.at(-1).text,'First. First explanation');
 const finishVoice=async()=>{
  if(preferred==='Urdu'){
   await action(()=>statusSetter({didJustFinish:false}));await action(()=>statusSetter({didJustFinish:true}));
  }else await action(()=>spoken.at(-1).onDone());
 };
 await finishVoice();assert.equal(await pending,true);
 await action(()=>{pending=renderer.root.findByType('Workflow').props.onStep(1);});await finishVoice();assert.equal(await pending,true);
 await action(()=>{pending=renderer.root.findByType('Workflow').props.onComplete();});
 assert.equal(preferred==='Urdu'?synth.at(-1):spoken.at(-1).text,answer.answer);
 await finishVoice();await pending;
 assert.equal(renderer.root.findByType('Workflow').props.enabled,false);assert(recorder.isRecording,'Must return to listening after full answer');
 // Replay must create a new lesson session. Barge-in cancels pending narration.
 const oldSession=board.props.session;
 await action(()=>renderer.root.findByType('Workflow').props.onReplay());board=renderer.root.findByType('Workflow');assert(board.props.enabled&&board.props.session>oldSession);
 await action(()=>{pending=board.props.onStep(0);});
 await meter(-20,1000);await meter(-20,200);await meter(-20,200);
 assert.equal(await pending,false);assert.equal(renderer.root.findByType('Workflow').props.enabled,false);
 // Late completion from interrupted audio must not resurrect the lesson.
 await finishVoice();assert.equal(renderer.root.findByType('Workflow').props.enabled,false);
 await action(()=>renderer.unmount());
 console.log(`PASS: ${preferred} App navigation -> question -> step voice -> full answer -> listening -> replay -> voice interruption`);
}
(async()=>{await run('English');await run('Urdu');})().catch(error=>{console.error(error);process.exitCode=1;});
