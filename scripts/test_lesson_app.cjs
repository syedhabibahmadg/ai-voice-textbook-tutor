// App integration: exercise navigation, microphone states and real lesson callbacks.
// Network/native audio are controlled fixtures; this is not a physical-device test.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const mobile=path.resolve(__dirname,'../mobile'),req=Module.createRequire(path.join(mobile,'package.json'));
const React=req('react'),{create,act}=req('react-test-renderer'),ts=req('typescript');
global.IS_REACT_ACT_ENVIRONMENT=true;
const workflow={kind:'flow',title:'Process',steps:[{label:'First',detail:'First explanation',source_id:'1'},{label:'Second',detail:'Second explanation',source_id:'1'}]};
const answer={answer:'The complete answer includes all the details.',workflow,grounded:true,citations:[],provider:'groq',mode:'generated'};
const downloads=[],transcriptions=[],chatRequests=[];let micPermissions=0;
let language='English',meterSetter,statusSetter,spoken=[],synth=[],played=[],now=10000,localeResults=false,voiceAvailable=true,forceVoiceFailure=false;
Date.now=()=>now;
const recorder={isRecording:false,uri:'fixture.wav',id:1,prepareToRecordAsync:async()=>{},record(){this.isRecording=true;},async stop(){this.isRecording=false;}};
const player={pause(){},replace(source){played.push(decodeURIComponent(source.uri.split('/audio/')[1]??source.uri));},play(){}};
const Speech={stop:async()=>{},getAvailableVoicesAsync:async()=>voiceAvailable?[{language:'en-US'}]:[],speak:(text,options)=>spoken.push({text,...options})};
const ScrollView=React.forwardRef((props,ref)=>{React.useImperativeHandle(ref,()=>({scrollTo(){}}));return React.createElement('ScrollView',props,props.children);});
const load=Module._load;
Module._load=function(name,parent,isMain){
 if(name==='react-native-svg')return {__esModule:true,default:'Svg',Path:'Path',Circle:'Circle',Text:'SvgText'};
 if(name==='./Home')return {__esModule:true,default:'Home'};
 if(name==='./Workflow')return {__esModule:true,default:'Workflow'};
 if(name==='react-native')return {Platform:{OS:'android'},View:'View',Text:'Text',Pressable:'Pressable',TextInput:'TextInput',ActivityIndicator:'ActivityIndicator',SafeAreaView:'SafeAreaView',ScrollView,StyleSheet:{create:v=>v},Linking:{openURL:async()=>{}},AppState:{addEventListener:()=>({remove(){}})}};
 if(name==='expo-file-system/legacy')return {cacheDirectory:'file:///cache/',downloadAsync:async(url,uri)=>{downloads.push(url);return {uri,status:200};}};
 if(name==='expo-status-bar')return {StatusBar:'StatusBar'};
 if(name==='expo-speech')return Speech;
 if(name==='expo-audio')return {AudioModule:{requestRecordingPermissionsAsync:async()=>{micPermissions++;return {granted:true};}},RecordingPresets:{HIGH_QUALITY:{android:{}}},setAudioModeAsync:async()=>{},useAudioRecorder:()=>recorder,useAudioRecorderState:()=>{const [state,set]=React.useState({metering:-160});meterSetter=set;return state;},useAudioPlayer:()=>player,useAudioPlayerStatus:()=>{const [state,set]=React.useState({didJustFinish:false});statusSetter=set;return state;}};
 if(name==='@react-native-async-storage/async-storage')return {__esModule:true,default:{multiGet:async()=>[['server','http://127.0.0.1:8001'],['language',language]],getItem:async()=>null,setItem:async()=>{}}};
 if(name==='./server')return {normalizeServer:v=>v,transcribeAudio:async(...args)=>{transcriptions.push(args);return 'Explain the process';},requestServer:async(base,url,body)=>{
  if(url.startsWith('/api/v1/ai/status'))return {};
  if(url==='/api/v1/grades')return [9,10,11,'12'];
  if(url.startsWith('/api/v1/subjects'))return ['Computer'];
  if(url.startsWith('/api/v1/textbooks'))return [{id:'book',title:'Computer.pdf',status:'ready',chunk_count:30}];
  if(url.startsWith('/api/v1/chapters'))return [{id:'1',page_start:1,page_end:10}];
  if(url==='/api/v1/chat'){chatRequests.push(body);return localeResults&&body.language==='Urdu'?{...answer,answer:'یہ پورا جواب ہے۔',workflow:{...workflow,title:'آسان خاکہ'}}:answer;}
  if(url==='/api/v1/speech/synthesize'){synth.push(body.text);if(forceVoiceFailure)throw new Error('Invalid voice request');return {audio_url:'/audio/'+encodeURIComponent(body.text)};}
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
async function askByVoice(){await meter(-20,1000);await meter(-20,150);await meter(-20,150);await meter(-160,1200);}
async function run(preferred,cloudEnglish=false){
 voiceAvailable=!cloudEnglish;
 language=preferred;spoken=[];synth=[];played=[];recorder.isRecording=false;
 let renderer;await action(()=>{renderer=create(React.createElement(App));});
 await action(()=>renderer.root.findByType('Home').props.onSubject('Computer',11));
 await action(()=>press(renderer,'Computer · Ready to talk'));
 await action(()=>press(renderer,'Talk about the whole book'));
 await action(()=>press(renderer,'Start voice conversation'));
 await askByVoice();
 let board=renderer.root.findByType('Workflow');assert(board.props.enabled);
 let pending;await action(()=>{pending=board.props.onStep(0);});
 assert.equal(preferred==='Urdu'||cloudEnglish?played.at(-1):spoken.at(-1).text,'First. First explanation');
 if(preferred==='Urdu'){assert(synth.includes('Second. Second explanation'));assert.equal(synth.filter(s=>s==='First. First explanation').length,1);}
 if(preferred==='Urdu'){
  const count=played.length;
  await action(()=>press(renderer,'Turn microphone off'));assert.equal(recorder.isRecording,false);assert(renderer.root.findByType('Workflow').props.enabled);assert.equal(played.length,count,'Mic off must not restart or stop narration');
  await action(()=>press(renderer,'Turn microphone on'));assert.equal(recorder.isRecording,true);
 }
 const finishVoice=async()=>{
  if(preferred==='Urdu'||cloudEnglish){
   await action(()=>statusSetter({didJustFinish:false}));await action(()=>statusSetter({didJustFinish:true}));
  }else await action(()=>spoken.at(-1).onDone());
 };
 await finishVoice();assert.equal(await pending,true);
 await action(()=>{pending=renderer.root.findByType('Workflow').props.onStep(1);});await finishVoice();assert.equal(await pending,true);
 await action(()=>{pending=renderer.root.findByType('Workflow').props.onComplete();});
 assert.equal(preferred==='Urdu'||cloudEnglish?played.at(-1):spoken.at(-1).text,answer.answer);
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
async function recovery(){
 language='English';spoken=[];recorder.isRecording=false;voiceAvailable=false;forceVoiceFailure=true;
 let renderer;await action(()=>{renderer=create(React.createElement(App));});
 await action(()=>renderer.root.findByType('Home').props.onSubject('Computer',11));
 await action(()=>press(renderer,'Computer · Ready to talk'));await action(()=>press(renderer,'Talk about the whole book'));await action(()=>press(renderer,'Start voice conversation'));
 await askByVoice();
 workflow.steps[0].explanation='First explanation. This complete section must be spoken, not only its label.';
 let pending;await action(()=>{pending=renderer.root.findByType('Workflow').props.onStep(0);});assert(renderer.root.findByType('Workflow').props.enabled,'Voice failure must preserve lesson');
 forceVoiceFailure=false;await action(()=>press(renderer,'Retry voice'));assert.equal(played.at(-1),workflow.steps[0].explanation);await action(()=>statusSetter({didJustFinish:false}));await action(()=>statusSetter({didJustFinish:true}));assert.equal(await pending,true);
 forceVoiceFailure=true;await action(()=>{pending=renderer.root.findByType('Workflow').props.onStep(1);});
 await action(()=>press(renderer,'Continue without voice'));assert.equal(await pending,true);
 const count=spoken.length;await action(()=>renderer.root.findByType('Workflow').props.onComplete());assert.equal(spoken.length,count);assert.equal(renderer.root.findByType('Workflow').props.enabled,false);
 await action(()=>renderer.unmount());delete workflow.steps[0].explanation;voiceAvailable=true;forceVoiceFailure=false;
 console.log('PASS: complete displayed section is spoken; voice failure preserves progress; retry and text fallback finish safely');
}
async function languageSwitch(){
 language='Urdu';localeResults=true;recorder.isRecording=false;
 let renderer;await action(()=>{renderer=create(React.createElement(App));});
 await action(()=>renderer.root.findByType('Home').props.onSubject('Computer',11));await action(()=>press(renderer,'Computer · Ready to talk'));await action(()=>press(renderer,'Talk about the whole book'));await action(()=>press(renderer,'Start voice conversation'));await askByVoice();
 assert.equal(renderer.root.findByType('Workflow').props.data.title,'آسان خاکہ');
 await action(()=>press(renderer,'Settings'));await action(()=>press(renderer,'English'));await action(()=>press(renderer,'Back'));
 assert.equal(renderer.root.findByType('Workflow').props.data.title,'Process');assert.equal(renderer.root.findByType('Workflow').props.enabled,false);
 await action(()=>press(renderer,'Show response text'));
 let reading;await action(()=>{reading=press(renderer,'Read full answer');});assert.equal(spoken.at(-1).text,answer.answer);await action(()=>spoken.at(-1).onDone());await reading;assert.equal(recorder.isRecording,false,'Reading a complete answer must not open the microphone');
 await action(()=>renderer.unmount());localeResults=false;
 console.log('PASS: Urdu -> English regenerates answer/diagram; full-answer playback works without opening microphone');
}
async function subjectVoiceTests(preferred){
 language=preferred;localeResults=false;voiceAvailable=true;spoken=[];played=[];recorder.isRecording=false;
 const permissionCount=micPermissions;let renderer;
 await action(()=>{renderer=create(React.createElement(App));});
 await action(()=>renderer.root.findByType('Home').props.onDemo());
 for(const subject of ['Biology','Chemistry','Physics','English','Math','Computer']){
  await action(()=>press(renderer,`Play ${subject} demo`));
  const url=new URL(downloads.at(-1));assert.equal(url.searchParams.get('subject'),subject);assert.equal(url.searchParams.get('language'),preferred);assert.equal(url.searchParams.get('grade'),'11');
  assert.equal(recorder.isRecording,false);assert.equal(micPermissions,permissionCount);
  await action(()=>statusSetter({didJustFinish:false}));await action(()=>statusSetter({didJustFinish:true}));
  assert.equal(transcriptions.at(-1)[2],preferred==='Urdu'?'ur':'en');
  assert.equal(chatRequests.at(-1).subject,subject);assert.equal(chatRequests.at(-1).chapter,null);assert.equal(chatRequests.at(-1).language,preferred);
  const board=renderer.root.findByType('Workflow');assert(board.props.enabled);
  async function finish(){if(preferred==='Urdu'){await action(()=>statusSetter({didJustFinish:false}));await action(()=>statusSetter({didJustFinish:true}));}else await action(()=>spoken.at(-1).onDone());}
  for(let i=0;i<2;i++){let pending;await action(()=>{pending=renderer.root.findByType('Workflow').props.onStep(i);});await finish();assert.equal(await pending,true);}
  let ending;await action(()=>{ending=renderer.root.findByType('Workflow').props.onComplete();});await finish();await ending;
  assert.equal(recorder.isRecording,false,'Test completion must not open microphone');
  assert.equal(micPermissions,permissionCount,'Sample tests must not request microphone permission');
  assert.equal(renderer.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel===(preferred==='Urdu'?'ڈیمو چلائیں':'Play demo')).props.disabled,false,'Demo button must be ready again');
  assert(!renderer.root.findAllByType('Pressable').some(n=>n.props.accessibilityLabel==='Turn microphone on'));
  await action(()=>press(renderer,preferred==='Urdu'?'ڈیمو سبق دیکھیں':'Try a demo lesson'));
 }
 await action(()=>press(renderer,'Class 12 demos'));
 assert(!renderer.root.findAllByType('Pressable').some(n=>n.props.accessibilityLabel==='Play Math demo'));
 await action(()=>renderer.unmount());
 console.log(`PASS: ${preferred} six-subject voice test buttons -> correct recorded audio/language/book -> live lesson -> ready; no microphone permission or recording`);
}
async function paragraphVoiceFlow(preferred){
 language=preferred;voiceAvailable=true;spoken=[];played=[];recorder.isRecording=false;
 workflow.introduction=preferred==='Urdu'?'یہ پہلے تعارف کا پیراگراف ہے۔':'This is the opening paragraph before the points.';
 workflow.conclusion=preferred==='Urdu'?'یہ آخر میں خلاصے کا پیراگراف ہے۔':'This is the conclusion after all the points.';workflow.complete_sections=true;
 let renderer;await action(()=>{renderer=create(React.createElement(App));});
 await action(()=>renderer.root.findByType('Home').props.onSubject('Computer',11));await action(()=>press(renderer,'Computer · Ready to talk'));await action(()=>press(renderer,'Talk about the whole book'));await action(()=>press(renderer,'Start voice conversation'));await askByVoice();
 const said=()=>preferred==='Urdu'?played.at(-1):spoken.at(-1).text;
 async function finish(){if(preferred==='Urdu'){await action(()=>statusSetter({didJustFinish:false}));await action(()=>statusSetter({didJustFinish:true}));}else await action(()=>spoken.at(-1).onDone());}
 assert.equal(said(),workflow.introduction);assert.equal(renderer.root.findByType('Workflow').props.stage,'introduction');assert.equal(renderer.root.findByType('Workflow').props.enabled,false);
 await finish();assert.equal(renderer.root.findByType('Workflow').props.stage,'introduction','Voice completion alone must not skip the drawing');
 await action(()=>renderer.root.findByType('Workflow').props.onIntroComplete());
 assert.equal(renderer.root.findByType('Workflow').props.stage,'steps');assert.equal(renderer.root.findByType('Workflow').props.enabled,true);
 for(let i=0;i<2;i++){let pending;await action(()=>{pending=renderer.root.findByType('Workflow').props.onStep(i);});await finish();assert.equal(await pending,true);}
 let pending;await action(()=>{pending=renderer.root.findByType('Workflow').props.onComplete();});assert.equal(said(),workflow.conclusion);assert.equal(renderer.root.findByType('Workflow').props.stage,'conclusion');
 await finish();await pending;assert.equal(renderer.root.findByType('Workflow').props.stage,'complete');
 assert.equal((preferred==='Urdu'?played:spoken.map(v=>v.text)).filter(v=>v===workflow.conclusion).length,1);
 await action(()=>renderer.unmount());delete workflow.introduction;delete workflow.conclusion;delete workflow.complete_sections;
 console.log(`PASS: ${preferred} introduction -> drawing/point narration -> conclusion exactly once`);
}
async function cueSynchronization(){
 language='English';voiceAvailable=true;spoken=[];played=[];recorder.isRecording=false;
 workflow.diagram={version:1,parts:[{id:'first',step:1,label:'First idea',shape:'rect',role:'input',x:10,y:10,w:35,h:25},{id:'second',step:2,label:'Result',shape:'rect',role:'result',x:55,y:65,w:35,h:25}],arrows:[{from:'first',to:'second',step:2,label:'Changes to',role:'process',kind:'flow',direction:'forward'}]};
 workflow.steps[0].cues=[{text:'The first full sentence.',targets:['first']},{text:'The second full sentence.',targets:['first']}];workflow.steps[1].cues=[{text:'The final full sentence.',targets:['second']}];
 let renderer;await action(()=>{renderer=create(React.createElement(App));});
 await action(()=>renderer.root.findByType('Home').props.onSubject('Computer',11));await action(()=>press(renderer,'Computer · Ready to talk'));await action(()=>press(renderer,'Talk about the whole book'));await action(()=>press(renderer,'Start voice conversation'));await askByVoice();
 let pending,settled=false;await action(()=>{pending=renderer.root.findByType('Workflow').props.onStep(0);pending.then(()=>settled=true);});
 assert.equal(spoken.at(-1).text,'The first full sentence.');assert.deepEqual(renderer.root.findByType('Workflow').props.highlightTargets,['first']);
 await action(()=>spoken.at(-1).onDone());assert.equal(spoken.at(-1).text,'The second full sentence.');assert.equal(settled,false,'A step must wait for all its sentence cues');
 await action(()=>spoken.at(-1).onDone());assert.equal(await pending,true);
 await action(()=>{pending=renderer.root.findByType('Workflow').props.onStep(1);});assert.deepEqual(renderer.root.findByType('Workflow').props.highlightTargets,['second']);assert.equal(spoken.at(-1).text,'The final full sentence.');
 await action(()=>spoken.at(-1).onDone());assert.equal(await pending,true);
 await action(()=>renderer.unmount());delete workflow.diagram;delete workflow.steps[0].cues;delete workflow.steps[1].cues;
 console.log('PASS: complete sentence cues highlight the correct shared part and each step waits for every spoken chunk');
}
async function classroomControls(){
 language='English';voiceAvailable=true;recorder.isRecording=false;
 const permissionsBefore=micPermissions;
 let renderer;await action(()=>{renderer=create(React.createElement(App));});
 const entry=()=>renderer.root.findAllByType('TextInput').find(n=>n.props.accessibilityLabel==='Your textbook question');
 const has=label=>renderer.root.findAllByType('Pressable').some(n=>n.props.accessibilityLabel===label);
 await action(()=>renderer.root.findByType('Home').props.onStart());
 assert(has('Class 11')&&has('Class 12'));assert(!has('Class 9')&&!has('Class 10'));
 await action(()=>press(renderer,'Class 12'));await action(()=>press(renderer,'Computer'));await action(()=>press(renderer,'Computer · Ready to talk'));
 await action(()=>press(renderer,'Chapter 1 · PDF pp. 1–10'));
 assert(!entry());assert(has('Type a question')&&has('Play demo')&&has('Start voice conversation'));
 await action(()=>press(renderer,'Type a question'));await action(()=>entry().props.onChangeText('My chapter question'));
 await action(()=>press(renderer,'Hide keyboard input'));assert(!entry());await action(()=>press(renderer,'Type a question'));assert.equal(entry().props.value,'My chapter question');
 await action(()=>press(renderer,'Ask tutor'));assert(!entry());
 assert.equal(chatRequests.at(-1).chapter,'1');assert.equal(chatRequests.at(-1).grade,12);
 const beforeCancelledDemo=chatRequests.length;
 await action(()=>{void press(renderer,'Play demo');});
 await action(()=>press(renderer,'End conversation'));
 await action(()=>statusSetter({didJustFinish:true}));
 assert.equal(chatRequests.length,beforeCancelledDemo,'A cancelled demo must ignore late audio completion');
 assert(!has('End conversation'));
 await action(()=>press(renderer,'Ask my own question'));
 await action(()=>{void press(renderer,'Play demo');});
 await action(()=>statusSetter({didJustFinish:false}));await action(()=>statusSetter({didJustFinish:true}));
 assert.deepEqual(chatRequests.at(-1).history,[]);assert.equal(chatRequests.at(-1).chapter,null);
 await action(()=>press(renderer,'Ask my own question'));
 await action(()=>press(renderer,'Type a question'));await action(()=>entry().props.onChangeText('A follow-up'));
 await action(()=>press(renderer,'Ask tutor'));assert.equal(chatRequests.at(-1).chapter,'1');assert.deepEqual(chatRequests.at(-1).history,['My chapter question']);
 assert.equal(micPermissions,permissionsBefore);assert.equal(recorder.isRecording,false);
 await action(()=>renderer.unmount());
 console.log('PASS: old-server grades filtered; typed input collapsed, preserves draft, sends within chapter; whole-book demo keeps conversation and chapter, never opens microphone');
}
(async()=>{
 if(process.argv.includes('--visual-release')){await paragraphVoiceFlow('English');await paragraphVoiceFlow('Urdu');return;}
 await classroomControls();
 if(process.argv.includes('--classroom')){await subjectVoiceTests('English');await subjectVoiceTests('Urdu');return;}
 await run('English');await run('Urdu');await run('English',true);voiceAvailable=true;await recovery();await languageSwitch();await subjectVoiceTests('English');await subjectVoiceTests('Urdu');await paragraphVoiceFlow('English');await paragraphVoiceFlow('Urdu');await cueSynchronization();
})().catch(error=>{console.error(error);process.exit(1);});
