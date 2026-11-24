import json
from fractions import Fraction
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app import providers as p
from app.math_solver import solve

@pytest.mark.parametrize('subject,labels,expected',[
 ('Biology',['Photosynthesis','DNA replication','Cell division','Heart circulation','Neuron'],['photosynthesis','dna','mitosis','heart','neuron']),
 ('Biology',['روشنی سے خوراک','جینیاتی مادہ','خلیے کی تقسیم','دل','اعصاب'],['photosynthesis','dna','mitosis','heart','neuron']),
 ('Chemistry',['Chemical bond','Reaction products','Titration','Periodic table','Molecule'],['bond','reaction','beaker','periodic','molecule']),
 ('Chemistry',['کیمیائی بندش','کیمیائی تعامل','تیزاب','دوری جدول','سالمہ'],['bond','reaction','beaker','periodic','molecule']),
 ('Physics',['Newton force','Motion and speed','Wave frequency','Refraction','Magnet'],['force','motion','wave','lens','magnet']),
 ('Physics',['قوت','حرکت','آواز کی لہر','عدسہ','مقناطیس'],['force','motion','wave','lens','magnet']),
 ('English',['Sentence subject and verb','Story characters','Compare themes'],['sentence','story','comparison']),
 ('English',['جملے میں فعل','کہانی کے کردار','موازنہ'],['sentence','story','comparison']),
 ('Mathematics',['Triangle','Fraction','Number line'],['triangle','fraction','numberline']),
])
def test_subject_specific_scene_choices(subject,labels,expected):
 assert [p.teaching_scene(label,'none',subject) for label in labels]==expected

def test_light_reaction_and_bond_actions_are_distinct():
 assert [p.teaching_scene(label,'plant','Biology') for label in ['Light‑Dependent Reactions','Light‑Independent Reactions (Calvin Cycle)']]==['light_reaction','calvin_cycle']
 assert [p.teaching_scene(label,'none','Biology') for label in ['روشنی پر مبنی','روشنی کے بغیر']]==['light_reaction','calvin_cycle']
 assert p.teaching_scene('غذا','none','Biology','غذا بدلتے ہیں')=='none'
 assert [p.teaching_scene(label,'atom','Chemistry') for label in ['Share Electrons','Transfer Electrons','Determine Polarity']]==['covalent_share','ionic_transfer','polar_bond']

def test_subject_isolation_and_legacy_client_compatibility():
 assert p.teaching_scene('Analysis of a poem','book','English')=='book'
 assert p.teaching_scene('Testing for starch','plant','Biology')=='plant'
 evidence=[dict(id='b:1',subject='Chemistry',text='Chemical bonds join atoms to form molecules.')]
 body=dict(answer='Bonds join atoms.',sources=[dict(id='b:1',quote=evidence[0]['text'])],workflow=dict(title='Bonding',steps=[dict(label=label,detail='Atoms share electrons.',source_id='b:1',visual='atom',scene='code',formula='H + H → H₂') for label in ['Bond formation','Molecule']]))
 result=p.validate(json.dumps(body),evidence)
 assert result['workflow']['subject']=='chemistry'
 assert [s['scene'] for s in result['workflow']['steps']]==['bond','molecule']
 assert all(s['visual']=='atom' for s in result['workflow']['steps'])
 assert result['workflow']['steps'][0]['formula']=='H + H → H₂'
 result['workflow']['steps'][0]['formula']='اردو'
 with pytest.raises(ValueError):p.require_response_language(result,'English')

@pytest.mark.parametrize('expression,expected',[
 ('2x+3=11','x = 4'),('3(x+2)=18','x = 4'),('x/2+1=3','x = 4'),
 ('solve two x plus three equals eleven','x = 4'),('دو ایکس جمع تین برابر گیارہ','x = 4'),
 ('1/2 + 3/4','5/4'),('(3+5)*2','16'),('2^3','8'),('۲x + ۳ = ۱۱','x = 4'),
 ('x^2-5x+6=0','x = 3, x = 2'),('x^2+2x+1=0','x = -1'),
 ('2x+3=2x+3','All real x'),('x+1=x+2','No solution'),
])
def test_exact_worked_solutions(expression,expected):
 result=solve(expression)
 assert result['result']==expected and result['verified']
 assert len(result['workflow']['steps'])>=3
 assert all(s['formula'] for s in result['workflow']['steps'])
 assert result['mode']=='local_math' and 'citations' not in result

def test_arithmetic_shows_actual_intermediate_work():
 result=solve('(3+5)*2')
 formulas=[s['formula'] for s in result['workflow']['steps']]
 assert '(3) + (5) = 8' in formulas
 assert '(8) × (2) = 16' in formulas
 assert len({s['detail'] for s in solve('2x+3=11')['workflow']['steps']})>=4

def test_graph_and_root_checks():
 result=solve('x^2-2=0')
 graph=result['graph']
 assert len(graph['points'])==81
 assert all(abs(p['y']-(p['x']**2-2))<1e-6 for p in graph['points'])
 assert all(abs(x*x-2)<1e-8 for x in graph['roots'])
 assert solve('x^2+1=0')['graph']['roots']==[]
 for a in range(-5,6):
  if not a:continue
  for b in range(-3,4):
   result=solve(f'{a}x+({b})=7')
   assert result['result']=='x = '+str(Fraction(7-b,a))
   assert result['verified']

@pytest.mark.parametrize('expression',[
 '__import__("os").system("echo bad")','x^1000000=1','9**999999999',
 '1/0','x^3=8','sin(x)=0','x/y=2','[1,2]','x+x','x=1=2','1e309','True',
])
def test_invalid_or_unsupported_input_is_localized(expression):
 with TestClient(app) as client:
  result=client.post('/api/v1/math/solve',json={'expression':expression,'language':'Urdu'})
  assert result.status_code==422
  assert 'لکھیں' in result.json()['detail']

def test_math_endpoint_does_not_need_cloud_or_book(monkeypatch):
 monkeypatch.setattr(p,'groq_client',lambda:pytest.fail('Math must not call cloud'))
 with TestClient(app) as client:
  for language in ['English','Urdu','Roman Urdu']:
   result=client.post('/api/v1/math/solve',json={'expression':'2x+3=11','language':language}).json()
   assert result['result']=='x = 4'
   if language=='Urdu':assert 'سوال' in result['workflow']['title']
   else:assert not p.re.search(r'[\u0600-\u06ff]',result['answer'])

def test_math_book_voice_chat_uses_the_same_verified_solver(monkeypatch):
 import importlib
 main=importlib.import_module('app.main')
 monkeypatch.setattr(main,'books',lambda:[dict(id='math-book',grade=11,subject='Math')])
 monkeypatch.setattr(main,'generate',lambda *args:pytest.fail('Explicit equation must be computed locally'))
 with TestClient(app) as client:
  result=client.post('/api/v1/chat',json=dict(grade=11,subject='Math',textbook='math-book',query='دو ایکس جمع تین برابر گیارہ',language='Urdu')).json()
  assert result['provider']=='local_math' and result['result']=='x = 4'
  assert result['citations']==[] and not result['grounded']
  assert result['graph']['roots']==[4]
  wrong=client.post('/api/v1/chat',json=dict(grade=12,subject='Math',textbook='math-book',query='2x+3=11'))
  assert wrong.status_code==422

def test_mobile_and_backend_rules_stay_in_sync():
 assert json.loads((p.Path(__file__).resolve().parents[1]/'mobile/subjectSceneRules.json').read_text(encoding='utf8'))==p.SCENE_RULES
