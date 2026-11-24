const assert=require('node:assert/strict');
const {retryVoice}=require(require('node:path').resolve(process.argv[2]));
(async()=>{
 let calls=0;const controller=new AbortController();
 assert.equal(await retryVoice(async()=>{if(++calls<3)throw new Error('Urdu voice unavailable');return 'audio';},controller.signal,async()=>{}),'audio');assert.equal(calls,3);
 calls=0;await assert.rejects(retryVoice(async()=>{calls++;throw new Error('Invalid text');},controller.signal,async()=>{}));assert.equal(calls,1);
 calls=0;const cancelled=new AbortController();await assert.rejects(retryVoice(async()=>{calls++;throw new Error('unavailable');},cancelled.signal,async()=>cancelled.abort()));assert.equal(calls,1);
 console.log('PASS: transient voice retry, permanent failure, cancellation without stale requests');
})().catch(e=>{console.error(e);process.exitCode=1;});
