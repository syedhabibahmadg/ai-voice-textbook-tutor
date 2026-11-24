import hashlib
import json
import shutil
import subprocess
from fastapi.testclient import TestClient
from app.main import app
from app.demo_questions import QUESTIONS,demo_asset
from app.math_solver import solve

def test_every_subject_has_its_own_recorded_question():
 hashes=[]
 with TestClient(app) as client:
  for grade,subjects in QUESTIONS.items():
   for subject in subjects:
    for language in ['English','Urdu']:
     path=demo_asset(subject,grade,language)
     assert path.is_file(),f'Missing {path.name}'
     response=client.get('/api/v1/speech/demo-question',params=dict(subject=subject,grade=grade,language=language))
     assert response.status_code==200 and response.headers['content-type']=='audio/mpeg'
     assert len(response.content)>1000
     hashes.append(hashlib.sha256(response.content).hexdigest())
 assert len(set(hashes))==22,'Subjects/languages must not reuse the computer recording'

def test_demo_route_is_bounded_and_old_computer_url_still_works():
 with TestClient(app) as client:
  assert client.get('/api/v1/speech/demo-question').status_code==200
  for params in [dict(subject='../Computer'),dict(subject='Physics',grade=13),dict(subject='Biology',language='Bad')]:
   assert client.get('/api/v1/speech/demo-question',params=params).status_code==422
  assert client.get('/api/v1/speech/demo-question',params=dict(subject='Math',grade=12)).status_code==404

def test_math_spoken_demo_question_is_supported():
 for question in [*QUESTIONS[11]['Math'],'دو ایکس جماعتین برابر گیارہ']:
  assert solve(question)['result']=='x = 4'

def test_recorded_samples_are_valid_short_audio():
 if not shutil.which('ffprobe'):return
 for grade,subjects in QUESTIONS.items():
  for subject in subjects:
   for language in ['English','Urdu']:
    result=subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','json',str(demo_asset(subject,grade,language))],capture_output=True,text=True,check=True)
    assert 0<float(json.loads(result.stdout)['format']['duration'])<30
