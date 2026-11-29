// Runs the real React component/hooks; native drawing and voice completion are test fixtures.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const mobile=path.resolve(__dirname,'../mobile'),req=Module.createRequire(path.join(mobile,'package.json'));
const React=req('react'),{create,act}=req('react-test-renderer'),ts=req('typescript');
global.IS_REACT_ACT_ENVIRONMENT=true;
let clock=0,id=0,frames=new Map();
global.requestAnimationFrame=cb=>{frames.set(++id,cb);return id;};global.cancelAnimationFrame=i=>frames.delete(i);
const load=Module._load;
Module._load=function(name,parent,isMain){
 if(name==='react-native')return {Modal:'Modal',SafeAreaView:'SafeAreaView',ScrollView:'ScrollView',View:'View',Text:'Text',Pressable:'Pressable',StyleSheet:{create:v=>v}};
 if(name==='react-native-svg')return {__esModule:true,default:'Svg',Circle:'Circle',Path:'Path'};
 return load.call(this,name,parent,isMain);
};
for(const ext of ['.ts','.tsx'])Module._extensions[ext]=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText,file);
const Workflow=require(path.join(mobile,'Workflow.tsx')).default;
const data={kind:'flow',title:'Test process',steps:[{label:'First step',detail:'Explain the first step.',source_id:'1'},{label:'Second step',detail:'Explain the second step.',source_id:'1'}]};
async function frame(){clock+=80;const batch=[...frames.values()];frames.clear();await act(async()=>{for(const cb of batch)cb(clock);});}
async function until(test){for(let i=0;i<600&&!test();i++)await frame();assert(test(),'Expected lesson state was not reached');}
function text(root){return root.findAllByType('Text').map(n=>n.children.join('')).join('\n');}
async function main(){
 let calls=[],pending=[],complete=0,replays=0,reads=[];
 const props={data,session:1,enabled:true,onStep:i=>{calls.push(i);return new Promise(resolve=>pending.push(resolve));},onComplete:async()=>{complete++;},onReplay:()=>replays++,onReadStep:i=>reads.push(i)};
 let renderer;await act(async()=>{renderer=create(React.createElement(Workflow,props));});
 await until(()=>calls.length===1);assert.deepEqual(calls,[0]);
 await act(async()=>renderer.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='Drawing speed').props.onPress());assert(text(renderer.root).includes('2×'));
 for(let i=0;i<50;i++)await frame();assert.deepEqual(calls,[0],'Drawing advanced before voice completed');
 await act(async()=>pending.shift()(true));await until(()=>calls.length===2);assert.deepEqual(calls,[0,1]);
 await act(async()=>pending.shift()(true));await until(()=>complete===1);
 for(let i=0;i<15;i++)await frame();
 assert(text(renderer.root).includes('Full diagram — tap a step to inspect'));
 // This two-node diagram is shorter than the viewport; test seven-node fit separately below.
 assert.equal(Number(renderer.root.findByType('Svg').props.viewBox.split(' ')[3]),430);
 const zoom=renderer.root.findAllByType('Pressable').find(n=>n.findAllByType('Text').some(t=>t.children.includes('Zoom in')));
 await act(async()=>zoom.props.onPress());for(let i=0;i<15;i++)await frame();assert(text(renderer.root).includes('Detail view'));
 await act(async()=>renderer.root.findAllByType('Pressable')[0].props.onPress());assert.equal(replays,1);
 // A seven-step completed lesson must zoom all the way out and keep all nodes visible.
 const seven={...data,steps:Array.from({length:7},(_,i)=>({...data.steps[0],label:`Step ${i+1}`}))};
 await act(async()=>renderer.update(React.createElement(Workflow,{...props,data:seven,session:2,onStep:async()=>true})));
 await until(()=>complete===2);for(let i=0;i<15;i++)await frame();
 const view=renderer.root.findByType('Svg').props.viewBox.split(' ').map(Number);assert.equal(view[1],0);assert(view[3]>1000);assert.equal(renderer.root.findAllByType('Pressable').filter(n=>n.props.accessibilityLabel?.startsWith('Step ')).length,7);
 await act(async()=>renderer.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='Open full screen diagram').props.onPress());
 const modal=renderer.root.findByType('Modal');assert.equal(renderer.root.findAllByType('Svg').length,2);
 await act(async()=>modal.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='Step 4').props.onPress());
 assert.equal(renderer.root.findAllByType('Modal').length,0);
 await act(async()=>renderer.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='Read selected step').props.onPress());assert.deepEqual(reads,[3]);
 // Interrupt while waiting for narration; resolving that stale narration must not continue.
 calls=[];pending=[];
 await act(async()=>renderer.update(React.createElement(Workflow,{...props,session:3})));
 await until(()=>calls.length===1);
 await act(async()=>renderer.update(React.createElement(Workflow,{...props,session:3,enabled:false})));
 await act(async()=>pending.shift()(true));for(let i=0;i<50;i++)await frame();assert.equal(calls.length,1);assert.equal(complete,2);
 // Replay creates a fresh gate, and Urdu text retains native RTL styles.
 const urdu={...data,title:'خاکہ',steps:data.steps.map(s=>({...s,label:'پہلا قدم'}))};
 await act(async()=>renderer.update(React.createElement(Workflow,{...props,data:urdu,urdu:true,session:4})));
 await until(()=>calls.length===2);assert(text(renderer.root).includes('پہلا قدم'));
 assert(renderer.root.findAllByType('Text').some(n=>Array.isArray(n.props.style)&&n.props.style.some(s=>s?.writingDirection==='rtl')));
 await act(async()=>renderer.unmount());await act(async()=>pending.shift()(false));
 console.log('PASS: real Workflow component waits for voice, completes, fits 7 steps, zooms, replays, cancels stale callbacks and renders Urdu RTL');
}
async function paragraphs(){
 let renderer,complete=0;const structured={...data,simulation:{kind:'computer',mode:'illustrative'},diagram:{version:1,parts:[{id:'a',label:'Start',shape:'rect',role:'input',step:1,x:10,y:10,w:35,h:25},{id:'b',label:'Finish',shape:'rect',role:'result',step:2,x:55,y:65,w:35,h:25}],arrows:[]},introduction:'A real introductory paragraph.',conclusion:'A real concluding paragraph.',steps:data.steps.map((s,i)=>({...s,label:`${i+1}. ${s.label}`}))};
 const props={data:structured,stage:'introduction',session:90,enabled:false,onStep:async()=>true,onComplete:async()=>{complete++;},onReplay:()=>{}};
 await act(async()=>{renderer=create(React.createElement(Workflow,props));});
 assert(text(renderer.root).includes(structured.introduction));assert(!text(renderer.root).includes(structured.conclusion));assert.equal(renderer.root.findAllByType('Svg').length,0,'No drawing before introduction finishes');
 await act(async()=>renderer.update(React.createElement(Workflow,{...props,stage:'steps',enabled:true,session:91})));
 assert(!text(renderer.root).includes(structured.conclusion));
 assert(renderer.root.findAllByType('View').some(n=>n.props.accessibilityLabel==='Shared topic canvas'),'A simulation must not hide progressive drawing');assert(!text(renderer.root).includes('Pause animation'));
 await until(()=>complete===1);
 await act(async()=>renderer.update(React.createElement(Workflow,{...props,stage:'conclusion',enabled:true,session:91})));
 assert(text(renderer.root).includes(structured.conclusion));assert(!text(renderer.root).includes('1. 1.'));
 await act(async()=>renderer.unmount());
 console.log('PASS: introductory paragraph before drawing, conclusion after points and no double numbering');
}
paragraphs().then(main).catch(error=>{console.error(error);process.exitCode=1;});
