const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const mobile=path.resolve(__dirname,'../mobile'),req=Module.createRequire(path.join(mobile,'package.json')),ts=req('typescript');
Module._extensions['.ts']=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,file);
const {buildScene,ROLE_COLORS}=require(path.join(mobile,'sceneDrawing.ts')),{advanceDrawing}=require(path.join(mobile,'drawing.ts'));
const examples=JSON.parse(fs.readFileSync(path.join(__dirname,'../tests/fixtures/scene_examples.json'),'utf8')),built={};
for(const [name,spec] of Object.entries(examples)){
 const scene=buildScene(spec,3);assert(scene,name);built[name]=scene;
 assert.equal(scene.diagram.nodes.length,3);assert.equal(new Set(scene.parts.map(p=>p.id)).size,spec.parts.length);
 assert.equal(scene.width,360);assert.equal(scene.height,500);
 assert(scene.strokes.length>0);
 for(const s of scene.strokes){assert(s.end>s.start);for(const p of s.points)assert(Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=360&&p.y>=0&&p.y<=500,`${name} out of bounds`);}
 for(const l of scene.labels)assert(l.reveal<=scene.diagram.duration&&l.x>=0&&l.y>=0&&l.x+l.w<=360&&l.y+l.h<=500,`${name}: ${l.id} label bounds`);
 for(let i=0;i<3;i++){const next=advanceDrawing(scene.diagram,0,scene.diagram.duration,i);assert.equal(next.step,i);assert.equal(next.time,scene.diagram.nodes[i].reveal);}
 for(const p of scene.parts.filter(p=>p.shape!=='anchor'))assert.equal(scene.labels.filter(l=>l.id===p.id).length,1,'Part should be built once, not repeated every step');
 assert(scene.labels.some(l=>l.arrowId!==undefined),'Labeled arrows required');
}
const force=built.physics.strokes.filter(s=>s.arrowId!==undefined&&!s.fill);assert.equal(force.length,2);assert(Math.abs(force[0].length/force[1].length-.5)<1e-5,'10 N arrow should be half of 20 N');
const tri=built.math.strokes.find(s=>s.partId==='triangle'),v=tri.points;
const lengths=[Math.hypot(v[1].x-v[0].x,v[1].y-v[0].y),Math.hypot(v[2].x-v[0].x,v[2].y-v[0].y),Math.hypot(v[2].x-v[1].x,v[2].y-v[1].y)].sort((a,b)=>a-b);
assert(Math.abs(lengths[0]/lengths[2]-3/5)<1e-6&&Math.abs(lengths[1]/lengths[2]-4/5)<1e-6);
assert(['3','4','5'].every(n=>built.math.labels.some(l=>l.text===n)));
assert.deepEqual(Object.keys(ROLE_COLORS),['input','process','result','context']);
assert.equal(buildScene({version:1,parts:[],arrows:[]},3),null);
assert.equal(buildScene({...examples.math,parts:[{...examples.math.parts[0],x:Infinity}]},3),null);
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(built));
console.log('PASS: five shared subject scenes, single-build parts, labeled arrows, narration gates, valid geometry, true 3/4/5 triangle and proportional 10/20 N forces');
