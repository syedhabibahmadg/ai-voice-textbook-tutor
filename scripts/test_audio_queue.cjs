const assert=require('node:assert/strict');
const {AudioQueue}=require(require('node:path').resolve(process.argv[2]));
(async()=>{
 const queue=new AudioQueue();let calls=0,resolve,signal;
 const load=s=>{calls++;signal=s;return new Promise(r=>resolve=r);};
 const warm=queue.get('next',load,false),play=queue.get('next',load,true);
 assert.equal(calls,1);resolve({audio_url:'/real'});assert.deepEqual(await play,await warm);
 assert(!signal.aborted);
 const cancelled=queue.get('other',s=>{signal=s;return new Promise((r,reject)=>s.addEventListener('abort',()=>reject(new Error('cancelled'))));},false);
 queue.clear();await assert.rejects(cancelled,/cancelled/);assert(signal.aborted);
 let fail=0;await assert.rejects(queue.get('retry',async()=>{fail++;throw new Error('unavailable');}));
 assert.equal(await queue.get('retry',async()=>{fail++;return 'recovered';}),'recovered');assert.equal(fail,2);
 console.log('PASS: one request for prefetch+playback, correct audio reuse, abandoned lesson cancellation, retry after failure');
})().catch(error=>{console.error(error);process.exitCode=1;});
