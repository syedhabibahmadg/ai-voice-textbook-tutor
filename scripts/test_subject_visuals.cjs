const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const mobile=path.resolve(__dirname,'../mobile'),req=Module.createRequire(path.join(mobile,'package.json')),ts=req('typescript');
Module._extensions['.ts']=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,file);
const {selectStepVisuals}=require(path.join(mobile,'visualSelection.ts')),{diagram}=require(path.join(mobile,'drawing.ts'));
const cases={
 Biology:[['Photosynthesis','DNA replication','Cell division','Heart','Neuron','Respiration'],['photosynthesis','dna','mitosis','heart','neuron','respiration']],
 Chemistry:[['Chemical bond','Reaction','Titration','Periodic table','Molecule'],['bond','reaction','beaker','periodic','molecule']],
 Physics:[['Force','Motion','Wave','Refraction','Magnet','Energy'],['force','motion','wave','lens','magnet','energy']],
 English:[['Sentence subject and verb','Story character','Compare themes'],['sentence','story','comparison']],
 Mathematics:[['Triangle','Fraction','Number line'],['triangle','fraction','numberline']],
};
for(const [subject,[labels,expected]] of Object.entries(cases))assert.deepEqual(selectStepVisuals(labels.map(label=>({label,detail:'Supported explanation.',visual:'none'})),subject),expected);
assert.deepEqual(selectStepVisuals(['ضیائی تالیف','خلیے کی تقسیم','اعصاب'].map(label=>({label,detail:'',visual:'none'})),'Biology'),['photosynthesis','mitosis','neuron']);
assert.deepEqual(selectStepVisuals([{label:'Analysis of a poem',detail:'',visual:'book'},{label:'Testing for starch',detail:'',visual:'plant'}],'English'),['book','plant']);
assert.deepEqual(selectStepVisuals(['Light‑Dependent Reactions','Light‑Independent Reactions (Calvin Cycle)','روشنی پر مبنی','روشنی کے بغیر'].map(label=>({label,detail:'',visual:'plant'})),'Biology'),['light_reaction','calvin_cycle','light_reaction','calvin_cycle']);
assert.deepEqual(selectStepVisuals([{label:'غذا',detail:'غذا بدلتے ہیں',visual:'none'}],'Biology'),['none']);
assert.deepEqual(selectStepVisuals(['Share Electrons','Transfer Electrons','Determine Polarity'].map(label=>({label,detail:'',visual:'atom'})),'Chemistry'),['covalent_share','ionic_transfer','polar_bond']);
const visuals=[...Object.values(cases).flatMap(c=>c[1]),'light_reaction','calvin_cycle','covalent_share','ionic_transfer','polar_bond'];
for(const width of [180,320]){
 const d=diagram(width,visuals.length,false,[],visuals),signatures=[];
 for(let i=0;i<visuals.length;i++){
  const strokes=d.strokes.filter(s=>s.node===i);assert(strokes.length>1);
  signatures.push(JSON.stringify(strokes.map(s=>s.points.map(p=>[+(p.x-d.nodes[i].x).toFixed(2),+(p.y-d.nodes[i].y).toFixed(2)]))));
 }
 assert.equal(new Set(signatures).size,visuals.length);
 for(const s of d.strokes)for(const p of s.points)assert(Number.isFinite(p.x)&&p.x>=0&&p.x<=width&&p.y>=0&&p.y<=d.height);
 for(const visual of ['none','reaction']){
  const node=diagram(width,1,true,[],[visual],['H + H → H₂']).nodes[0];
  assert(node.formulaTop+85<=node.height);
  assert(node.formulaTop+85<=node.labelTop||node.labelTop+node.labelHeight<=node.formulaTop,'Notation overlaps label');
  if(visual!=='none')assert(node.formulaTop>=130,'Notation overlaps picture');
 }
}
console.log('PASS: 28 distinct subject scenes, English/Urdu selection, domain isolation, narrow-screen bounds and non-overlapping notation');
