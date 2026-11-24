const assert=require('node:assert/strict'),path=require('node:path');
const {selectStepVisuals}=require(path.resolve(process.argv[2]));
const {diagram}=require(path.join(path.dirname(path.resolve(process.argv[2])),'drawing.js'));
const labels=['Requirements Gathering','Design','Coding','Testing','Deployment','Maintenance'];
const expected=['requirements','blueprint','code','testing','deployment','maintenance'];
const steps=labels.map(label=>({label,detail:'Software is created in this step.',visual:'computer'}));
assert.deepEqual(selectStepVisuals(steps),expected);
assert.deepEqual(selectStepVisuals(['ضرورتیں','نقشہ بنانا','Code لکھنا','جانچ','نصب','دیکھ بھال'].map(label=>({label,detail:'Software',visual:'computer'}))),expected);
assert.deepEqual(selectStepVisuals([{label:'First idea',detail:'',visual:'apple'},{label:'Second idea',detail:'',visual:'apple'}]),['apple','none']);
assert.deepEqual(selectStepVisuals([{label:'Genetic Code',detail:'',visual:'cell'},{label:'Code of Conduct',detail:'',visual:'book'}]),['cell','book']);
for(const width of [180,320]){
 const visuals=[...expected,'analysis','database','network','leaf','seed'];const d=diagram(width,visuals.length,true,[],visuals);
 const signatures=[];
 for(let i=0;i<visuals.length;i++){
  const strokes=d.strokes.filter(s=>s.node===i&&s.fill);assert(strokes.length>0);
  signatures.push(JSON.stringify(strokes.map(s=>s.points.map(p=>[+(p.x-d.nodes[i].x).toFixed(2),+(p.y-d.nodes[i].y).toFixed(2)]))));
 }
 assert.equal(new Set(signatures).size,visuals.length);
 for(const s of d.strokes)for(const p of s.points)assert(Number.isFinite(p.x)&&p.x>=0&&p.x<=width&&p.y>=0&&p.y<=d.height);
}
console.log('PASS: distinct English/Urdu teaching scenes, repeated-object suppression, scientific/ethical code guard and 11 bounded scene drawings');
