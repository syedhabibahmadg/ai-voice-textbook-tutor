// Exercise stroke interpolation and layout at actual narrow phone widths.
const assert=require('node:assert/strict');
const {trace,diagram,advanceDrawing,boardCamera}=require(require('node:path').resolve(process.argv[2]));
const points=[{x:0,y:0},{x:10,y:0},{x:10,y:10}];
assert.deepEqual(trace(points,5).at(-1),{x:5,y:0});
assert.deepEqual(trace(points,15).at(-1),{x:10,y:5});
assert.deepEqual(trace(points,100).at(-1),{x:10,y:10});
assert.deepEqual(trace(points,0).at(-1),{x:0,y:0});
for(const width of [180,280,390])for(const count of [2,7])for(const flow of [true,false]){
 const d=diagram(width,count,flow);
 assert.equal(d.nodes.length,count);
 assert.equal(d.strokes.length,flow?count+(count-1)*2:count*2);
 let previous=0;
 for(const stroke of d.strokes){
  assert(stroke.start>=previous);assert(stroke.end>stroke.start);previous=stroke.end;
  for(const p of stroke.points){assert(p.x>=0&&p.x<=width);assert(p.y>=0&&p.y<=d.height);}
  const partial=trace(stroke.points,stroke.length/2),end=partial.at(-1);
  assert(Number.isFinite(end.x)&&Number.isFinite(end.y));
 }
 for(let i=0;i<count;i++){
  const outline=d.strokes.filter(s=>s.node===i).at(-1);
  assert.equal(d.nodes[i].reveal,outline.end);
  assert.deepEqual(outline.points[0],outline.points.at(-1));
 }
 assert(d.duration>previous);
 // Even a late frame must stop at each narration gate, never skip a step.
 let time=0;
 for(let i=0;i<count;i++){
  const next=advanceDrawing(d,time,1e6,i);
  assert.equal(next.step,i);assert.equal(next.time,d.nodes[i].reveal);assert.equal(next.done,false);
  assert.equal(advanceDrawing(d,next.time,1e6,i).time,next.time);
  time=next.time;
 }
 assert.equal(advanceDrawing(d,time,1e6,count).done,true);
 const camera=boardCamera(width,Math.max(430,d.height),0);
 assert(camera.top>=0&&camera.left>=0);
 assert(d.height*camera.scale<=430+1e-6);
 assert(width*camera.scale<=width);
}
console.log('PASS: pen strokes, 12 phone layouts, narration gates and full-diagram fit');
