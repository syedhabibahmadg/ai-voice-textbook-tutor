"""Actual HTTP voice-turn load test. No microphone/playback or sustained-user claims."""
import asyncio,json,time,sys,subprocess,os,argparse
from pathlib import Path
import httpx
ROOT=Path(__file__).resolve().parents[1];sys.path[:0]=[str(ROOT),str(ROOT/'backend')]
from app.catalog import books
async def run():
 parser=argparse.ArgumentParser();parser.add_argument('--base',default='http://127.0.0.1:8000');parser.add_argument('--bases',default='');parser.add_argument('--users',default='1,2,4');parser.add_argument('--output',default='evaluation/voice-load.json');args=parser.parse_args()
 bases=[b.strip().rstrip('/') for b in args.bases.split(',') if b.strip()]
 levels=[int(n) for n in args.users.split(',')]
 if any(n<1 or n>20 for n in levels):parser.error('Use 1 to 20 simulated clients')
 rows=[];base=args.base.rstrip('/')
 catalog=books();subjects=['Computer','Biology','Chemistry','Physics']
 async with httpx.AsyncClient(base_url=base,timeout=240,trust_env=False) as client:
  for count in levels:
   async def user(i):
    language=os.getenv('LOAD_TEST_LANGUAGE') or ('English' if i%2==0 else 'Urdu');subject=subjects[i%4];book=next(b for b in catalog if b['grade']==11 and b['subject']==subject and b.get('chunk_count'));start=time.perf_counter();stage='transcription';result={'clients':count,'client':i,'language':language,'subject':subject,'success':False}
    assigned=bases[i%len(bases)] if bases else base
    result['server']=assigned
    try:
     path=ROOT/'backend/assets/demos'/f'11-{subject.lower()}-{language.lower()}.mp3'
     r=await client.post(assigned+'/api/v1/speech/transcribe',files={'file':(path.name,path.read_bytes(),'audio/mpeg')},data={'language':'en' if language=='English' else 'ur'});r.raise_for_status();query=r.json()['text'];result['stt_seconds']=round(time.perf_counter()-start,2)
     stage='answer';answer_start=time.perf_counter();r=await client.post(assigned+'/api/v1/chat',json={'grade':11,'subject':subject,'textbook':book['id'],'query':query,'language':language});r.raise_for_status();a=r.json();result.update(answer_seconds=round(time.perf_counter()-answer_start,2),provider=a.get('provider'),fallback=a.get('fallback_reason'),answer_queue_ms=int(r.headers.get('x-queue-wait-ms','0')))
     if a.get('provider') not in ['groq','ollama'] or not a.get('grounded'):raise ValueError('No generated grounded answer')
     stage='speech';text=a['answer'];chunks=[]
     while len(text)>1500:
      cut=max(text.rfind(' ',0,1500),1);chunks.append(text[:cut]);text=text[cut:].strip()
     if text:chunks.append(text)
     total=0
     for chunk in chunks:
      r=await client.post(assigned+'/api/v1/speech/synthesize',json={'text':chunk,'language':language});r.raise_for_status();r=await client.get(assigned+r.json()['audio_url']);r.raise_for_status();total+=len(r.content)
      if 'first_audio_seconds' not in result:result['first_audio_seconds']=round(time.perf_counter()-start,2)
     result.update(success=True,audio_bytes=total,tts_chunks=len(chunks))
    except Exception as e:result.update(failed_stage=stage,error_type=type(e).__name__,http_status=getattr(getattr(e,'response',None),'status_code',None),retry_after=getattr(getattr(e,'response',None),'headers',{}).get('retry-after'))
    result['seconds']=round(time.perf_counter()-start,2);return result
   batch=await asyncio.gather(*(user(i) for i in range(count)));rows.extend(batch);print(json.dumps(batch),flush=True)
   destination=Path(args.output);destination.parent.mkdir(parents=True,exist_ok=True)
   destination.write_text(json.dumps({'scope':'Real concurrent HTTP recorded-audio turns: STT -> generated grounded answer -> full-answer TTS/audio download. Speech caches may be used. One round per level; no physical microphones/playback or sustained-user capacity.','results':rows},indent=2),encoding='utf8')
asyncio.run(run())
