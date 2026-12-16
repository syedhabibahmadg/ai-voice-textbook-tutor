"""Real HTTP laptop load test. Retrieval capacity is NOT concurrent AI/voice capacity."""
import argparse,asyncio,json,time,platform,statistics
from pathlib import Path
import httpx
async def main():
 p=argparse.ArgumentParser();p.add_argument('--base',default='http://127.0.0.1:8025');p.add_argument('--output',default='evaluation/laptop-load.json');args=p.parse_args()
 async with httpx.AsyncClient(base_url=args.base,timeout=60,trust_env=False) as client:
  books=(await client.get('/api/v1/textbooks',params={'grade':11,'subject':'Chemistry'})).json();book=next(b for b in books if b.get('chunk_count'))
  payload={'grade':11,'subject':'Chemistry','textbook':book['id'],'query':'What is ionization energy?','language':'English'}
  await client.post('/api/v1/search',json=payload)
  results=[]
  for users in [1,5,10,20,50]:
   times=[];errors=[]
   async def worker():
    for _ in range(3):
     start=time.perf_counter()
     try:
      r=await client.post('/api/v1/search',json=payload);r.raise_for_status()
      if not r.json().get('passages'):raise ValueError('No evidence')
      times.append(time.perf_counter()-start)
     except Exception as e:errors.append(type(e).__name__)
   start=time.perf_counter();await asyncio.gather(*(worker() for _ in range(users)));elapsed=time.perf_counter()-start
   ordered=sorted(times);row={'simulated_concurrent_clients':users,'requests':users*3,'successful':len(times),'errors':len(errors),'success_percent':round(100*len(times)/(users*3),2),'p95_seconds':round(ordered[min(len(ordered)-1,int(len(ordered)*.95))],3) if ordered else None,'throughput_requests_second':round(len(times)/elapsed,2)};results.append(row);print(json.dumps(row),flush=True)
 report={'hardware':{'platform':platform.platform(),'processor':platform.processor()},'scope':'Warm local HTTP textbook retrieval only; one laptop, three requests/client. Not real users, sustained capacity, AI generation or voice.','results':results}
 Path(args.output).write_text(json.dumps(report,indent=2),encoding='utf8')
asyncio.run(main())
