const assert=require('node:assert/strict');
const {narrationChunks}=require(require('node:path').resolve(process.argv[2]));
for(const text of ['Short answer.','وضاحت کے ساتھ ہر قدم سمجھیں۔ '.repeat(400),'A'.repeat(4001),'First step.\n'.repeat(800)]){
 const chunks=narrationChunks(text);
 assert(chunks.every(c=>c.length<=1800&&c.length>0));
 assert.equal(chunks.join('').replace(/\s/g,''),text.trim().replace(/\s/g,''));
}
assert.deepEqual(narrationChunks(''),[]);
assert.equal(narrationChunks('**Heading**: `code`')[0],'Heading: code');
console.log('PASS: complete English/Urdu narration, long answers and endpoint-safe chunks');
