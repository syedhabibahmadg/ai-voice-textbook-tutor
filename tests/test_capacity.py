import asyncio
import httpx
from fastapi import FastAPI, Request
from app.capacity import Admission, Busy, ClassroomAdmission


def test_ten_concurrent_clients_queue_without_mixing_context():
 async def run():
  app=FastAPI();app.add_middleware(ClassroomAdmission)
  active=peak=0
  @app.post('/api/v1/chat')
  async def chat(request:Request):
   nonlocal active,peak
   data=await request.json();active+=1;peak=max(peak,active)
   await asyncio.sleep(.01)
   active-=1;return data
  @app.get('/health')
  async def health():return {'status':'ok'}
  async with httpx.AsyncClient(transport=httpx.ASGITransport(app),base_url='http://test') as client:
   payloads=[{'client':i,'query':f'Question {i}','language':'Urdu' if i%2 else 'English','chapter':str(i)} for i in range(10)]
   responses=await asyncio.gather(*(client.post('/api/v1/chat',json=p) for p in payloads))
   assert all(r.status_code==200 for r in responses)
   assert [r.json() for r in responses]==payloads
   assert peak==2
   assert len({r.headers['x-request-id'] for r in responses})==10
   assert any(int(r.headers['x-queue-wait-ms'])>0 for r in responses)
   assert (await client.get('/health')).status_code==200
 asyncio.run(run())


def test_overflow_and_timeout_release_slots():
 async def run():
  gate=Admission(1,1,.02)
  async with gate.enter():
   async def waiter():
    try:
     async with gate.enter():pass
    except Busy as exc:return exc.status
   pending=asyncio.create_task(waiter());await asyncio.sleep(.005)
   try:
    async with gate.enter():raise AssertionError('Overflow was admitted')
   except Busy as exc:assert exc.status==429
   assert await pending==503
  async with gate.enter():assert gate.active==1
  assert gate.active==gate.waiting==0
 asyncio.run(run())


def test_cancelled_waiter_does_not_leak_capacity():
 async def run():
  gate=Admission(1,1,1)
  async with gate.enter():
   async def wait():
    async with gate.enter():pass
   task=asyncio.create_task(wait());await asyncio.sleep(.005);task.cancel()
   try:await task
   except asyncio.CancelledError:pass
  async with gate.enter():pass
  assert gate.active==gate.waiting==0
 asyncio.run(run())
