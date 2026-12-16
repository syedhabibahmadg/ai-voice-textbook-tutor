const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const mobile=path.resolve(__dirname,'../mobile'),req=Module.createRequire(path.join(mobile,'package.json')),React=req('react'),{create,act}=req('react-test-renderer'),ts=req('typescript');
global.IS_REACT_ACT_ENVIRONMENT=true;let clock=0,id=0,frames=new Map();global.requestAnimationFrame=f=>{frames.set(++id,f);return id;};global.cancelAnimationFrame=id=>frames.delete(id);
const load=Module._load;Module._load=function(name,parent,isMain){if(name==='react-native')return {View:'View',Text:'Text',Pressable:'Pressable',StyleSheet:{create:v=>v}};if(name==='react-native-svg')return {__esModule:true,default:'Svg',Path:'Path'};return load.call(this,name,parent,isMain);};
for(const ext of ['.ts','.tsx'])Module._extensions[ext]=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText,file);
const MathVisual=require(path.join(mobile,'MathVisual.tsx')).default;
const styles=v=>Array.isArray(v)?Object.assign({},...v):v||{};
async function render(spec){let r;await act(async()=>{r=create(React.createElement(MathVisual,{spec}));});for(let i=0;i<12;i++){clock+=80;const batch=[...frames.values()];frames.clear();await act(async()=>batch.forEach(f=>f(clock)));}return r;}
(async()=>{
 for(const kind of ['division','multiplication']){
  const r=await render({kind,groups:3,each:4,total:12});
  assert.equal(r.root.findAllByType('View').filter(v=>styles(v.props.style).width===10).length,12);
  assert.equal(r.root.findAllByType('View').filter(v=>styles(v.props.style).borderColor==='#A3C5B6').length,3);
  assert(r.root.findAllByType('Text').some(v=>v.children.join('')===(kind==='division'?'12 ÷ 3 = 4':'3 × 4 = 12')));
  await act(async()=>r.unmount());
 }
 let r=await render({kind:'fractions',operator:'+',denominator:4,numerators:[2,3,5],labels:['1/2','3/4','5/4']});
 const segments=r.root.findAllByType('View').filter(v=>styles(v.props.style).borderRightWidth===1);
 assert.equal(segments.length,16);assert.equal(segments.filter(v=>styles(v.props.style).backgroundColor!=='#F1F5F2').length,10);await act(async()=>r.unmount());
 r=await render({kind:'balance',coefficient:2,constant:3,rhs:11,remove:true});
 assert.equal(r.root.findAllByType('View').filter(v=>styles(v.props.style).width===25).length,2);
 assert.equal(r.root.findAllByType('View').filter(v=>styles(v.props.style).opacity===.35).length,6,'Remove three dots on each side');
 assert(r.root.findAllByType('Text').some(v=>v.children.join('')==='2x = 8'));await act(async()=>r.unmount());
 r=await render({kind:'division',groups:1000000,each:4,total:4000000});assert.equal(r.toJSON(),null);await act(async()=>r.unmount());assert.equal(frames.size,0);
 console.log('PASS: exact object counts, equal groups, improper fraction bars, balanced subtraction, invalid data bounds and animation cleanup');
})().catch(e=>{console.error(e);process.exitCode=1;});
