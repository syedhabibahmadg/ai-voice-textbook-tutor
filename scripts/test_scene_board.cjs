const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const mobile=path.resolve(__dirname,'../mobile'),req=Module.createRequire(path.join(mobile,'package.json')),ts=req('typescript'),React=req('react'),{create,act}=req('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;let id=0,clock=0,frames=new Map();global.requestAnimationFrame=cb=>{frames.set(++id,cb);return id;};global.cancelAnimationFrame=i=>frames.delete(i);
const load=Module._load;Module._load=function(name,parent,isMain){if(name==='react-native')return {ScrollView:'ScrollView',View:'View',Text:'Text',Pressable:'Pressable',StyleSheet:{create:x=>x}};if(name==='react-native-svg')return {__esModule:true,default:'Svg',Circle:'Circle',Path:'Path'};return load.call(this,name,parent,isMain);};
for(const ext of ['.ts','.tsx'])Module._extensions[ext]=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText,file);
const SceneBoard=require(path.join(mobile,'SceneBoard.tsx')).default,{buildScene}=require(path.join(mobile,'sceneDrawing.ts'));
const spec=JSON.parse(fs.readFileSync(path.join(__dirname,'../tests/fixtures/scene_examples.json'),'utf8')).photosynthesis,scene=buildScene(spec,3);
async function frame(){clock+=80;const batch=[...frames.values()];frames.clear();await act(async()=>batch.forEach(cb=>cb(clock)));}
(async()=>{
 let renderer,selected=[];const props={scene,time:scene.diagram.nodes[0].reveal,selected:0,targets:['plant'],explaining:true,pulse:.8,overview:false,urdu:false,session:1,onSelect:i=>selected.push(i)};
 await act(async()=>{renderer=create(React.createElement(SceneBoard,props));});
 assert(renderer.root.findAllByType('Text').some(n=>n.children.join('')==='Leaf'));
 assert(!renderer.root.findAllByType('Text').some(n=>n.children.join('')==='Glucose'),'Future parts must stay hidden');
 assert(renderer.root.findAllByType('Path').some(n=>n.props.fillOpacity===.8),'Narrated part should highlight');
 assert(!renderer.root.findAllByType('Pressable').some(n=>n.props.accessibilityLabel==='Reveal diagram answer'));
 await act(async()=>renderer.update(React.createElement(SceneBoard,{...props,time:scene.diagram.duration,explaining:false,overview:true,urdu:true})));
 for(let i=0;i<10;i++)await frame();
 const [x,y,width,height]=renderer.root.findByType('Svg').props.viewBox.split(' ').map(Number);
 assert(width>0&&height>0);
 for(const label of scene.labels) {
  assert(label.x>=x&&label.y>=y&&label.x+label.w<=x+width&&label.y+label.h<=y+height,
   `Overview clips ${label.text}`);
 }
 await act(async()=>renderer.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='Reveal diagram answer').props.onPress());
 assert(renderer.root.findAllByType('Text').some(n=>n.children.join('')===spec.quiz.answer));assert.deepEqual(selected,[2]);
 assert(renderer.root.findAllByType('Text').some(n=>n.props.style?.writingDirection==='rtl'));
 await act(async()=>renderer.unmount());assert.equal(frames.size,0);
 console.log('PASS: real shared canvas reveals parts cumulatively, highlights narration target, fits overview, respects RTL, reveals quiz answer and cancels animation');
})().catch(e=>{console.error(e);process.exit(1);});
