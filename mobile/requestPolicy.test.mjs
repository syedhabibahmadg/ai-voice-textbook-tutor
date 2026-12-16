import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareDemo,requestTimeout} from './requestPolicy.ts';
test('first failed connection recovers before downloading',async()=>{
 let checks=0,downloads=0;
 const result=await prepareDemo(async()=>{if(++checks===1)throw new TypeError('Network request failed');},async()=>{downloads++;return 'audio';},new AbortController().signal,async()=>{});
 assert.equal(result,'audio');assert.equal(checks,2);assert.equal(downloads,1);
});
test('first failed download recovers without submitting an AI question',async()=>{
 let calls=0;
 const result=await prepareDemo(async()=>{},async()=>{if(++calls===1)throw new TypeError('Network request failed');return 'audio';},new AbortController().signal,async()=>{});
 assert.equal(result,'audio');assert.equal(calls,2);
});
test('unreachable server stops after three attempts',async()=>{
 let calls=0;
 await assert.rejects(prepareDemo(async()=>{calls++;throw new Error('Cannot reach server');},async()=>{},new AbortController().signal,async()=>{}));assert.equal(calls,3);
});
test('cancellation prevents retry and download',async()=>{
 const controller=new AbortController();let downloads=0;
 await assert.rejects(prepareDemo(async()=>{controller.abort();throw new Error('Network request failed');},async()=>{downloads++;},controller.signal,async()=>{}));assert.equal(downloads,0);
});
test('permanent download errors are not retried',async()=>{
 let calls=0;await assert.rejects(prepareDemo(async()=>{},async()=>{calls++;throw new Error('Sample download failed (404).');},new AbortController().signal,async()=>{}));assert.equal(calls,1);
});
test('answer and audio deadlines include backend waiting time',()=>{
 assert.equal(requestTimeout('/api/v1/chat'),240000);assert.equal(requestTimeout('/api/v1/speech/synthesize'),120000);assert.equal(requestTimeout('/health'),20000);
});
