const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const mobile=path.resolve(__dirname,'../mobile'),req=Module.createRequire(path.join(mobile,'package.json')),ts=req('typescript');
Module._extensions['.ts']=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,file);
const {mathSpeech}=require(path.join(mobile,'mathSpeech.ts'));
assert.equal(mathSpeech('8 / 2 = 4'),'8 divided by 2 equals 4');
assert.equal(mathSpeech('3 × 4 = 12'),'3 multiplied by 4 equals 12');
assert.equal(mathSpeech('3 x 4 = 12'),'3 multiplied by 4 equals 12');
assert.equal(mathSpeech('2x + 3 = 11'),'2 multiplied by ex plus 3 equals 11');
assert.equal(mathSpeech('x² = 9'),'ex squared equals 9');
assert.equal(mathSpeech('8 / 2 = 4','Urdu'),'8 تقسیم 2 برابر 4');
assert.equal(mathSpeech('3 × 4 = 12','Urdu'),'3 ضرب 4 برابر 12');
assert.equal(mathSpeech('2x + 3 = 11','Urdu'),'2 ضرب ایکس جمع 3 برابر 11');
for(const language of ['English','Urdu','Roman Urdu']){
 for(const value of ['x = (8) / (2) = 4','x₁ = (5 + 1) / (2) = 3','x = (−b ± √D) / (2a)','1/2 + 3/4 = 5/4']){
  const spoken=mathSpeech(value,language);assert(!/[\/×÷*=±√²^]/.test(spoken));assert.equal(mathSpeech(spoken,language),spoken,'Cache/device/cloud normalization must be idempotent');
 }
}
assert.equal(mathSpeech('Keep the right-hand side balanced.'),'Keep the right-hand side balanced.');
console.log('PASS: English/Urdu/Roman Urdu division, multiplication vs variable x, powers, roots, grouping, and idempotent speech preparation');
