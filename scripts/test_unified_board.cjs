// Runs the real React component/hooks; native drawing and voice completion are test fixtures.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const mobile=path.resolve(__dirname,'../mobile'),req=Module.createRequire(path.join(mobile,'package.json'));
const React=req('react'),{create,act}=req('react-test-renderer'),ts=req('typescript');
global.IS_REACT_ACT_ENVIRONMENT=true;
let clock=0,id=0,frames=new Map();
global.requestAnimationFrame=cb=>{frames.set(++id,cb);return id;};global.cancelAnimationFrame=i=>frames.delete(i);
const load=Module._load;
Module._load=function(name,parent,isMain){
 if(name==='./RealityScene')return {__esModule:true,default:'RealityScene'};
 if(name==='react-native-safe-area-context')return {SafeAreaView:'SafeAreaView'};
 if(name==='react-native')return {Modal:'Modal',SafeAreaView:'SafeAreaView',ScrollView:'ScrollView',View:'View',Text:'Text',Pressable:'Pressable',StyleSheet:{create:v=>v}};
 if(name==='react-native-svg')return {__esModule:true,default:'Svg',Circle:'Circle',Path:'Path'};
 return load.call(this,name,parent,isMain);
};
for(const ext of ['.ts','.tsx'])Module._extensions[ext]=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText,file);
const Workflow=require(path.join(mobile,'Workflow.tsx')).default;

const scene=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../tests/fixtures/scene_examples.json'),'utf8')).photosynthesis;
const data={title:'Photosynthesis',introduction:'PRIVATE INTRO PARAGRAPH',conclusion:'PRIVATE CONCLUSION PARAGRAPH',simulation:{kind:'plant',mode:'illustrative'},diagram:scene,steps:[1,2,3].map(i=>({label:'Step '+i,detail:'PRIVATE EXPLANATION '+i,source_id:'s1'}))};
(async()=>{let renderer;await act(async()=>{renderer=create(React.createElement(Workflow,{data,stage:'complete',session:1,enabled:false,onStep:async()=>true,onComplete:async()=>{},onReplay:()=>{}}));});
const text=renderer.root.findAllByType('Text').map(n=>n.children.join('')).join(' ');
assert(!text.includes('PRIVATE'),'Paragraphs must stay behind response button');
assert.equal(renderer.root.findAllByType('View').filter(n=>n.props.accessibilityLabel==='Unified learning board').length,1);
assert.equal(renderer.root.findByType('RealityScene').props.compact,true);
assert(renderer.root.findAllByType('View').some(n=>n.props.accessibilityLabel==='Shared topic canvas'));
assert(!renderer.root.findAllByType('Pressable').some(n=>['Switch scene and concept map','Drawing speed','Reveal diagram answer'].includes(n.props.accessibilityLabel)));
await act(async()=>renderer.unmount());console.log('PASS: one board contains animation and pen chart; paragraphs and mode controls hidden');})().catch(e=>{console.error(e);process.exit(1);});
