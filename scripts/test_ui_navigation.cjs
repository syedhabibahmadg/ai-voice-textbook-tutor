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
let systemBack,multiple=false;
const load=Module._load;
Module._load=function(name,parent,isMain){
 if(name==='react-native-safe-area-context')return {SafeAreaProvider:'SafeAreaProvider',SafeAreaView:'SafeAreaView',initialWindowMetrics:null};
 if(name==='react-native-svg')return {__esModule:true,default:'Svg',Path:'Path',Circle:'Circle',Text:'SvgText'};
 if(name==='./Home')return {__esModule:true,default:'Home'};
 if(name==='./Workflow')return {__esModule:true,default:'Workflow'};
 if(name==='react-native')return {BackHandler:{addEventListener:(event,fn)=>{assert.equal(event,'hardwareBackPress');systemBack=fn;return {remove(){systemBack=null}};}},useWindowDimensions:()=>({width:390,height:844}),Platform:{OS:'android'},View:'View',Text:'Text',Pressable:'Pressable',TextInput:'TextInput',ActivityIndicator:'ActivityIndicator',SafeAreaView:'SafeAreaView',ScrollView,StyleSheet:{create:v=>v},Linking:{openURL:async()=>{}},AppState:{addEventListener:()=>({remove(){}})}};
 if(name==='expo-file-system/legacy')return {cacheDirectory:'file:///cache/',downloadAsync:async(url,uri)=>{downloads.push(url);return {uri,status:200};}};
 if(name==='expo-status-bar')return {StatusBar:'StatusBar'};
 if(name==='expo-speech')return Speech;
 if(name==='expo-audio')return {AudioModule:{requestRecordingPermissionsAsync:async()=>{micPermissions++;return {granted:true};}},RecordingPresets:{HIGH_QUALITY:{android:{}}},setAudioModeAsync:async()=>{},useAudioRecorder:()=>recorder,useAudioRecorderState:()=>{const [state,set]=React.useState({metering:-160});meterSetter=set;return state;},useAudioPlayer:()=>player,useAudioPlayerStatus:()=>{const [state,set]=React.useState({didJustFinish:false});statusSetter=set;return state;}};
 if(name==='@react-native-async-storage/async-storage')return {__esModule:true,default:{multiGet:async()=>[['server','http://127.0.0.1:8001'],['language',language]],getItem:async()=>null,setItem:async()=>{}}};
 if(name==='./server')return {normalizeServer:v=>v,transcribeAudio:async(...args)=>{transcriptions.push(args);return 'Explain the process';},requestServer:async(base,url,body)=>{
  if(url.startsWith('/api/v1/ai/status'))return {};
  if(url==='/api/v1/grades')return [9,10,11,'12'];
  if(url.startsWith('/api/v1/subjects'))return ['Computer'];
  if(url.startsWith('/api/v1/textbooks'))return [{id:'book',title:'Computer.pdf',status:'ready',chunk_count:30},...(multiple?[{id:'extra',title:'Workbook.pdf',status:'ready',chunk_count:12}]:[])];
  if(url.startsWith('/api/v1/chapters'))return [{id:'1',page_start:1,page_end:10}];
  if(url==='/api/v1/chat'){chatRequests.push(body);return localeResults&&body.language==='Urdu'?{...answer,answer:'یہ پورا جواب ہے۔',workflow:{...workflow,title:'آسان خاکہ'}}:answer;}
  if(url==='/api/v1/speech/synthesize'){synth.push(body.text);if(forceVoiceFailure)throw new Error('Invalid voice request');return {audio_url:'/audio/'+encodeURIComponent(body.text)};}
  throw new Error('Unexpected fixture URL '+url);
 }};
 return load.call(this,name,parent,isMain);
};
for(const ext of ['.ts','.tsx'])Module._extensions[ext]=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText,file);
const App=require(path.join(mobile,'App.tsx')).default;
async function action(fn){await act(async()=>{await fn();for(let i=0;i<30;i++)await Promise.resolve();});}
function control(r,label){const c=r.root.findAllByType('Pressable').find(x=>x.props.accessibilityLabel===label);assert(c,'Missing '+label);return c;}
async function press(r,label){await action(()=>control(r,label).props.onPress());}
(async()=>{
 let r;await action(()=>{r=create(React.createElement(App));});assert.equal(r.root.findAllByType('SafeAreaProvider').length,1);
 assert.equal(systemBack(),false);
 await action(()=>r.root.findByType('Home').props.onTests());
 await press(r,'Back');assert(r.root.findByType('Home'));
 await action(()=>r.root.findByType('Home').props.onSubject('Computer',12));
 assert(control(r,'Talk about the whole book'));await press(r,'Back');assert(r.root.findByType('Home'));
 await action(()=>r.root.findByType('Home').props.onStart());
 for(const label of ['Learn','Math lab','Voice tests','Settings'])assert(control(r,label));
 await press(r,'Math lab');
 const topBack=control(r,'Back');
 assert.equal(r.root.findByType('ScrollView').findAllByProps({accessibilityLabel:'Back'}).length,0);
 assert(topBack.findAllByType('Text').some(t=>t.children.join('')==='Back'));
 await press(r,'Back');await press(r,'11');await press(r,'Computer');
 assert(control(r,'Talk about the whole book'));
 await action(()=>{assert.equal(systemBack(),true);});assert(control(r,'Computer'));
 multiple=true;
 await press(r,'Computer');assert(control(r,'Workbook · Ready to talk'));await press(r,'Back');
 multiple=false;
 await press(r,'Computer');
 await press(r,'Chapter 1 · PDF pp. 1–10');assert(control(r,'Start voice conversation'));assert(control(r,'Turn microphone on'));
 await press(r,'Show response text');assert(control(r,'Hide response text'));
 await press(r,'Learn');await press(r,'11');await press(r,'Computer');await press(r,'Talk about the whole book');assert(control(r,'Start voice conversation'));
 await press(r,'Math lab');assert.equal(r.root.findByProps({accessibilityLabel:'Math problem'}).props.value,'2x + 3 = 11');
 await press(r,'Voice tests');await press(r,'Test class 12');assert.equal(control(r,'Test Math voice').props.disabled,true);await press(r,'Test class 11');assert.equal(control(r,'Test Math voice').props.disabled,false);
 await press(r,'Settings');await press(r,'Urdu');assert.equal(control(r,'Urdu').props.accessibilityState.checked,true);await press(r,'Math lab');assert(r.root.findAllByType('Text').some(x=>x.children.join('').includes('حساب کی عملی کلاس')));await action(()=>r.unmount());
 const Home=require(path.join(mobile,'Home.tsx')).default;
 const chosen=[];
 const opts={base:'http://fixture',grade:11,ready:true,busy:false,error:'',language:'English',onStart(){},onGrade(){},onTests(){},onSettings(){},onSubject:(...a)=>chosen.push(a)};
 await action(()=>{r=create(React.createElement(Home,opts));});
 for(const label of ['Start learning','Class 11','Class 12','Voice tests','Settings','Study Computer'])assert(control(r,label));
 assert(!r.root.findAllByProps({accessibilityLabel:'Math lab'}).length);
 await press(r,'Study Computer');assert.deepEqual(chosen.pop(),['Computer',11]);
 await action(()=>r.update(React.createElement(Home,{...opts,grade:12})));
 await press(r,'Study Computer');assert.deepEqual(chosen.pop(),['Computer',12]);
 await action(()=>r.root.findByProps({accessibilityLabel:'Search subjects'}).props.onChangeText('biology'));
 assert(!r.root.findAllByProps({accessibilityLabel:'Study Computer'}).length);
 await press(r,'Clear search');assert(control(r,'Study Computer'));
 await action(()=>r.unmount());
 console.log('PASS: Home class tabs, search, settings, voice tests, no solver shortcut, direct chapters, book choice and pinned/system Back');
})().catch(e=>{console.error(e);process.exitCode=1;});
