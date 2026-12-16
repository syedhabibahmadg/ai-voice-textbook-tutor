"""Coalesce overlapping identical work only; no completed-answer cache."""
from concurrent.futures import Future
from copy import deepcopy
import threading

class SingleFlight:
 def __init__(self):
  self.lock=threading.Lock();self.pending={}
 def run(self,key,work):
  with self.lock:
   future=self.pending.get(key);leader=future is None
   if leader:future=Future();self.pending[key]=future
  if not leader:return deepcopy(future.result(timeout=180))
  try:
   value=work();future.set_result(value);return deepcopy(value)
  except BaseException as exc:
   future.set_exception(exc);raise
  finally:
   with self.lock:self.pending.pop(key,None)
