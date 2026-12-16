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
 if(name==='react-native-safe-area-context')return {SafeAreaView:'SafeAreaView'};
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
 const input=()=>renderer.root.findByProps({accessibilityLabel:'Math problem'});
 await action(()=>press(renderer,'Two equations'));assert.equal(input().props.value,'2x + y = 11; x − y = 1');
 await action(()=>press(renderer,'Clear problem'));assert.equal(input().props.value,'');
 await action(()=>press(renderer,'Insert x'));assert.equal(input().props.value,'x');
 await action(()=>input().props.onChangeText('2x + 3 = 11'));
 await action(()=>{press(renderer,'Solve & draw');});assert.equal(requests[0][0],'/api/v1/math/solve');
 await until(()=>reads.length===1);assert.equal(reads[0],fixtures.English.workflow.introduction);assert.equal(renderer.root.findAllByProps({accessibilityLabel:'Computed function graph'}).length,0,'Math introduction must precede graph');for(let i=0;i<20;i++)await frame();assert.equal(reads.length,1,'Math board must wait for speech');
 assert(!renderer.root.findAllByType('Text').some(n=>n.children.join('')==='x = 4'));
 assert(renderer.root.findAllByProps({accessibilityLabel:'Live equation drawing'}).length);
 await action(()=>pending.shift()(true));await until(()=>reads.length===2);
 assert(reads[1].includes('multiplied by ex'),'Coefficient and variable must be spoken unambiguously');
 assert(!/[\/×÷=]/.test(reads[1]),'Narration must not contain raw math operators');
 await action(()=>press(renderer,'Voice on'));await action(()=>press(renderer,'Continue without voice'));
 await action(()=>press(renderer,'Pen 1×'));
 await action(()=>press(renderer,'Pause pen'));
 for(let i=0;i<180;i++)await frame();
 assert(!renderer.root.findAllByType('Text').some(n=>n.children.join('')==='x = 4'));
 await action(()=>press(renderer,'Resume pen'));
 await until(()=>renderer.root.findAllByType('Svg').some(n=>n.props.accessibilityLabel==='Computed function graph'));
 await action(()=>press(renderer,'Center graph point'));
 assert(renderer.root.findAllByType('Text').some(n=>n.children.join('').includes('x = 0   y = -8')));
 await action(()=>press(renderer,'Next graph point'));
 assert(!renderer.root.findAllByType('Text').some(n=>n.children.join('').includes('x = 0   y = -8')));
 for(let i=0;i<25;i++)await frame();
 assert(renderer.root.findAllByType('Text').some(n=>n.children.join('')==='x = 4'));
 assert.equal(renderer.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='Read calculation step 4').props.disabled,false,'Completed working can be read individually');
 assert(renderer.root.findAllByType('Text').some(n=>n.children.join('').includes('x = (')),'Shared math canvas must show the actual divide/substitute working');
 await action(()=>renderer.update(React.createElement(MathLab,{...props,language:'Urdu'})));
 assert.equal(renderer.root.findAllByProps({accessibilityLabel:'Worked mathematics board'}).length,0,'Language switch must clear stale solution');
 await action(()=>{press(renderer,'حل کریں اور خاکہ بنائیں');});
 await until(()=>renderer.root.findAllByType('Svg').some(n=>n.props.accessibilityLabel==='Computed function graph'));
 assert(renderer.root.findAllByType('Text').some(n=>n.children.join('')==='سوال کا پورا حل'));
 await action(()=>press(renderer,'Edit problem'));fail=true;await action(()=>{press(renderer,'حل کریں اور خاکہ بنائیں');});
 assert(renderer.root.findAllByType('Text').some(n=>n.props.accessibilityRole==='alert'&&n.children.join('')==='Unsupported equation'));
 assert.equal(renderer.root.findAllByProps({accessibilityLabel:'Worked mathematics board'}).length,0,'Failed solve must clear previous solution');
 await action(()=>renderer.unmount());assert.equal(frames.size,0);
 console.log('PASS: real MathLab solve, narrated step gating, voice-off continuation, formula board, calculated graph, Urdu switching, error recovery and cleanup');
})().catch(e=>{console.error(e);process.exit(1);});
