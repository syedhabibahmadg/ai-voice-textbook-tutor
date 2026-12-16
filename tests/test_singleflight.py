from concurrent.futures import ThreadPoolExecutor
import threading
from app.singleflight import SingleFlight

def test_overlapping_calls_share_work_without_caching_answer(monkeypatch):
 from concurrent.futures import Future
 from app import singleflight
 joined=threading.Event()
 class ObservedFuture(Future):
  def result(self,*args,**kwargs):joined.set();return super().result(*args,**kwargs)
 monkeypatch.setattr(singleflight,'Future',ObservedFuture)
 flight=SingleFlight();entered=threading.Event();release=threading.Event();calls=[]
 def work():calls.append(1);entered.set();assert release.wait(2);return {'answer':[]}
 with ThreadPoolExecutor(max_workers=2) as pool:
  a=pool.submit(flight.run,'same-context',work);assert entered.wait(1)
  b=pool.submit(flight.run,'same-context',work)
  # Both pending calls use one result, then the completed entry is removed.
  assert joined.wait(1);assert len(calls)==1
  release.set();first=a.result();second=b.result()
 assert first==second
 first['answer'].append('changed');assert not second['answer']
 assert flight.pending=={}
 flight.run('same-context',work);assert len(calls)==2

def test_different_contexts_never_share_results():
 flight=SingleFlight()
 assert flight.run('book-a|Urdu',lambda:'A')=='A'
 assert flight.run('book-b|English',lambda:'B')=='B'
