// Real MathLab + Workflow + MathPlot hooks. Calculation fixtures come from Python solver.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const mobile=path.resolve(__dirname,'../mobile'),req=Module.createRequire(path.join(mobile,'package.json'));
const React=req('react'),{act,create}=req('react-test-renderer'),ts=req('typescript');
const fixtures=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
global.IS_REACT_ACT_ENVIRONMENT=true;
let clock=0,id=0,frames=new Map();
global.requestAnimationFrame=cb=>{frames.set(++id,cb);return id;};global.cancelAnimationFrame=i=>frames.delete(i);
const load=Module._load;
Module._load=function(name,parent,isMain){
 if(name==='react-native')return {Modal:'Modal',SafeAreaView:'SafeAreaView',ScrollView:'ScrollView',View:'View',Text:'Text',TextInput:'TextInput',ActivityIndicator:'ActivityIndicator',Pressable:'Pressable',StyleSheet:{create:v=>v}};
 if(name==='react-native-svg')return {__esModule:true,default:'Svg',Circle:'Circle',Path:'Path',Text:'SvgText'};
 return load.call(this,name,parent,isMain);
};
for(const ext of ['.ts','.tsx'])Module._extensions[ext]=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText,file);
const MathLab=require(path.join(mobile,'MathLab.tsx')).default;
const action=async fn=>act(async()=>{await fn();for(let i=0;i<8;i++)await Promise.resolve();});
async function frame(){clock+=80;const batch=[...frames.values()];frames.clear();await action(()=>batch.forEach(cb=>cb(clock)));}
async function until(test){for(let i=0;i<1600&&!test();i++)await frame();assert(test(),'Expected math lesson state was not reached');}
function press(renderer,label){const button=renderer.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel===label);assert(button,'Missing '+label);return button.props.onPress();}
(async()=>{
 let renderer,pending=[],reads=[],requests=[],fail=false;
 const props={language:'English',request:async(url,body)=>{requests.push([url,body]);if(fail)throw Error('Unsupported equation');return fixtures[body.language];},onNarrate:text=>{reads.push(text);return new Promise(resolve=>pending.push(resolve));},onStop:()=>{while(pending.length)pending.shift()(false);}};
 await action(()=>{renderer=create(React.createElement(MathLab,props));});
 await action(()=>{press(renderer,'Solve & draw');});assert.equal(requests[0][0],'/api/v1/math/solve');
 await until(()=>reads.length===1);assert.equal(reads[0],fixtures.English.workflow.introduction);assert.equal(renderer.root.findAllByType('Svg').length,0,'Math introduction must precede drawing');for(let i=0;i<20;i++)await frame();assert.equal(reads.length,1,'Math board must wait for speech');
 await action(()=>pending.shift()(true));await until(()=>reads.length===2);
 await action(()=>press(renderer,'Voice on'));await action(()=>press(renderer,'Continue without voice'));
 await until(()=>renderer.root.findAllByType('Svg').some(n=>n.props.accessibilityLabel==='Computed function graph'));
 for(let i=0;i<25;i++)await frame();
 assert(renderer.root.findAllByType('Text').some(n=>n.children.join('')==='x = 4'));
 assert(renderer.root.findAllByType('Text').some(n=>n.children.join('').includes('x = (')),'Shared math canvas must show the actual divide/substitute working');
 await action(()=>renderer.update(React.createElement(MathLab,{...props,language:'Urdu'})));
 assert.equal(renderer.root.findAllByType('Svg').length,0,'Language switch must clear stale solution');
 await action(()=>{press(renderer,'حل کریں اور خاکہ بنائیں');});
 await until(()=>renderer.root.findAllByType('Svg').some(n=>n.props.accessibilityLabel==='Computed function graph'));
 assert(renderer.root.findAllByType('Text').some(n=>n.children.join('')==='سوال کا پورا حل'));
 fail=true;await action(()=>{press(renderer,'حل کریں اور خاکہ بنائیں');});
 assert(renderer.root.findAllByType('Text').some(n=>n.props.accessibilityRole==='alert'&&n.children.join('')==='Unsupported equation'));
 assert.equal(renderer.root.findAllByType('Svg').length,0,'Failed solve must clear previous solution');
 await action(()=>renderer.unmount());assert.equal(frames.size,0);
 console.log('PASS: real MathLab solve, narrated step gating, voice-off continuation, formula board, calculated graph, Urdu switching, error recovery and cleanup');
})().catch(e=>{console.error(e);process.exit(1);});
