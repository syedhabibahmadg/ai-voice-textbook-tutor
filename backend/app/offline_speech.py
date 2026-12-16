"""Reuse a Windows speech engine instead of launching PowerShell per audio chunk."""
import atexit
import json
import subprocess
import threading

SCRIPT=r'''
Add-Type -AssemblyName System.Speech
$speaker=New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
 while($null -ne ($line=[Console]::ReadLine())) {
  try {
   $job=$line | ConvertFrom-Json
   $speaker.SetOutputToWaveFile($job.output)
   $speaker.Speak([System.IO.File]::ReadAllText($job.input))
   $speaker.SetOutputToNull()
   [Console]::WriteLine('OK')
  } catch { [Console]::WriteLine('ERROR') }
 }
} finally { $speaker.Dispose() }
'''

class SpeechWorker:
 def __init__(self):self.lock=threading.Lock();self.process=None
 def close(self):
  process=self.process
  if process and process.poll() is None:process.kill()
  self.process=None
 def render(self,input_path,output_path):
  with self.lock:
   if self.process is None or self.process.poll() is not None:
    self.process=subprocess.Popen(['powershell.exe','-NoProfile','-NonInteractive','-Command',SCRIPT],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True,encoding='utf-8',creationflags=subprocess.CREATE_NO_WINDOW)
   process=self.process
   timer=threading.Timer(30,process.kill)
   try:
    timer.start()
    process.stdin.write(json.dumps({'input':str(input_path),'output':str(output_path)})+'\n');process.stdin.flush()
    if process.stdout.readline().strip()!='OK':raise RuntimeError('Offline speech worker failed')
   except Exception:
    self.close();raise
   finally:timer.cancel()

worker=SpeechWorker()
atexit.register(worker.close)
