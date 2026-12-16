const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const mobile=path.resolve(__dirname,'../mobile'),req=Module.createRequire(path.join(mobile,'package.json')),ts=req('typescript'),React=req('react'),{create,act}=req('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;let frames=new Map(),id=0,clock=0,reduced=false;
global.requestAnimationFrame=cb=>{frames.set(++id,cb);return id;};global.cancelAnimationFrame=id=>frames.delete(id);
const load=Module._load;Module._load=function(name,parent,main){
 if(name==='react-native')return {View:'View',Text:'Text',AccessibilityInfo:{isReduceMotionEnabled:async()=>reduced,addEventListener:()=>({remove(){}})}};
 if(name==='react-native-svg')return {__esModule:true,default:'Svg',Defs:'Defs',ClipPath:'ClipPath',Rect:'Rect',Text:'InkText',Path:'Path',G:'G',Ellipse:'Ellipse'};
 return load.call(this,name,parent,main);
};
for(const ext of ['.ts','.tsx'])Module._extensions[ext]=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText,file);
const {introVisuals}=require(path.join(mobile,'introVisuals.ts')); assert(introVisuals('SDLC','Software helps us use a computer.','Computer').every(v=>v.visual==='computer')); assert(!introVisuals('Photosynthesis','Plants use sunlight.','Biology').some(v=>v.visual==='calvin_cycle'));

const Board=require(path.join(mobile,'IntroBoard.tsx')).default,{titleLines,strokeTiming}=require(path.join(mobile,'introBoardModel.ts'));
async function frame(){clock+=80;const batch=[...frames.values()];frames.clear();await act(async()=>batch.forEach(cb=>cb(clock)));}
const tags={Svg:'svg',Defs:'defs',ClipPath:'clipPath',Rect:'rect',InkText:'text',Path:'path',G:'g',Ellipse:'ellipse'};
function svg(node){if(typeof node==='string')return node.replace(/&/g,'&amp;').replace(/</g,'&lt;');if(!node)return '';const tag=tags[node.type];if(!tag)return '';let attrs='';for(let [k,v] of Object.entries(node.props)){if(['children','accessible','accessibilityLabel'].includes(k))continue;if(k==='width'&&tag==='svg')v=400;if(k==='height'&&tag==='svg')v=node.props.viewBox.split(' ')[3];if(k!=='viewBox'&&k!=='clipPath')k=k.replace(/[A-Z]/g,s=>'-'+s.toLowerCase());else if(k==='clipPath')k='clip-path';attrs+=` ${k}="${String(v).replace(/"/g,'&quot;')}"`; }return `<${tag}${attrs}>${(node.children??[]).map(svg).join('')}</${tag}>`;}
(async()=>{
 assert.equal(titleLines('One two three',7).join(' '),'One two three');
 const timing=strokeTiming(Array(500).fill(500),3000);assert(timing.at(-1).end<=12001);
 for(const [subject,title,label] of [['Biology','Photosynthesis','Light capture'],['Chemistry','Covalent bond','Electron sharing'],['Physics','Force and motion','Force'],['Computer','SDLC stages','Coding'],['English','Sentence parts','Subject and verb'],['Mathematics','Triangle geometry','Triangle']]){
  let complete=0;const data={subject,title,introduction:title+' '+label,steps:[{label,detail:title,source_id:'p'}]};let renderer;
  const props={data,playing:false,urdu:false,onComplete:()=>complete++};await act(async()=>{renderer=create(React.createElement(Board,props));});
  for(let i=0;i<5;i++)await frame();assert.equal(complete,0);assert.equal(renderer.root.findAllByType('Rect')[0].props.width,0);
  await act(async()=>renderer.update(React.createElement(Board,{...props,playing:true})));
  for(let i=0;i<10;i++)await frame();const before=renderer.root.findAllByType('Rect')[0].props.width;
  await act(async()=>renderer.update(React.createElement(Board,props)));for(let i=0;i<10;i++)await frame();assert.equal(renderer.root.findAllByType('Rect')[0].props.width,before,'Paused voice must pause drawing');
  await act(async()=>renderer.update(React.createElement(Board,{...props,playing:true})));
  for(let i=0;i<240&&!complete;i++)await frame();assert.equal(complete,1,subject);assert(renderer.root.findAllByType('Path').length>2,subject+' needs an actual illustration');
  if(subject==='Biology'){const out=path.resolve(__dirname,'../../work/intro-board-verified.svg');fs.writeFileSync(out,svg(renderer.root.findByType('Svg').toJSON?.()??renderer.toJSON().children[0]));}
  for(let i=0;i<10;i++)await frame();assert.equal(complete,1);await act(async()=>renderer.unmount());assert.equal(frames.size,0);
 }
 reduced=true;let completed=0;let r;await act(async()=>{r=create(React.createElement(Board,{data:{title:'ضیائی تالیف',subject:'Biology',steps:[{label:'روشنی',detail:'plant',source_id:'p'}]},playing:true,urdu:true,onComplete:()=>completed++}));});assert.equal(completed,1);assert(r.root.findAllByType('InkText').some(n=>n.children.includes('ضیائی تالیف')));await act(async()=>r.unmount());
 console.log('PASS: six subjects, drawing/voice pause, bounded duration, exactly-once completion, cancellation and Urdu reduced-motion rendering');
})().catch(e=>{console.error(e);process.exit(1);});
