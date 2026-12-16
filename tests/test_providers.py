import json
from types import SimpleNamespace
from concurrent.futures import ThreadPoolExecutor
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app import providers as p

EVIDENCE=[dict(id='real:12:0',book_id='real',chapter='1',grade=11,subject='Chemistry',page=12,text='Ionization energy is the energy needed to remove one electron from an atom.')]

@pytest.mark.parametrize('payload',[[],None,{'answer':'Answer','sources':None},{'answer':'Answer','sources':['real:12:0']}])
def test_malformed_provider_json_is_repairable(payload):
    with pytest.raises(ValueError):p.validate(json.dumps(payload),EVIDENCE)

def fake_groq(content):
    return SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=lambda **kwargs:SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=content))],usage=None))))

def test_verified_generated_sources(monkeypatch):
    monkeypatch.setenv('AI_PROVIDER','groq')
    monkeypatch.setattr(p,'selected_groq_model',lambda:'verified-test-model')
    content=json.dumps({'answer':'It takes energy to remove an electron from an atom.','sources':[{'id':'real:12:0','quote':'energy needed to remove one electron'}]})
    monkeypatch.setattr(p,'groq_client',lambda:fake_groq(content))
    result=p.generate('What is ionization energy?',EVIDENCE)
    assert result['provider']=='groq' and result['citations'][0]['page']==12
    assert result['citations'][0]['subject']=='Chemistry'

def test_repair_receives_rejected_json_and_can_recover_second_attempt(monkeypatch):
    monkeypatch.setattr(p,'selected_groq_model',lambda:'verified-test-model')
    invalid=json.dumps({'answer':'An answer','sources':[{'id':'invented','quote':'invented source text'}]})
    valid=json.dumps({'answer':'Energy is needed to remove an electron.','sources':[{'id':'real:12:0','quote':'energy needed to remove one electron'}]})
    calls=[]
    def completion(model,**kwargs):
        calls.append(kwargs)
        if len(calls)>1:
            assert kwargs['messages'][-2]=={'role':'assistant','content':invalid}
            assert 'unsupported_citation' in kwargs['messages'][-1]['content']
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=valid if len(calls)==3 else invalid))],usage=None),model
    monkeypatch.setattr(p,'groq_completion',completion)
    result=p.generate('What is ionization energy?',EVIDENCE)
    assert result['grounded'] and len(calls)==3

def test_invented_citation_never_switches_provider(monkeypatch):
    monkeypatch.setenv('AI_PROVIDER','auto')
    monkeypatch.setattr(p,'selected_groq_model',lambda:'verified-test-model')
    monkeypatch.setattr(p,'groq_client',lambda:fake_groq(json.dumps({'answer':'An answer','sources':[{'id':'invented','quote':'invented source text'}]})))
    result=p.generate('Question',EVIDENCE)
    assert result['provider']=='groq' and result['fallback_reason']=='generated_evidence_validation_failed'

def test_groq_unavailable_falls_back(monkeypatch):
    monkeypatch.setenv('AI_PROVIDER','groq')
    monkeypatch.setattr(p,'selected_groq_model',lambda:(_ for _ in ()).throw(ConnectionError()))
    result=p.generate('What is ionization energy?',EVIDENCE)
    assert result['provider']=='groq' and not result['grounded']

def test_abstention_does_not_fallback(monkeypatch):
    monkeypatch.setenv('AI_PROVIDER','groq')
    monkeypatch.setattr(p,'selected_groq_model',lambda:'verified-test-model')
    monkeypatch.setattr(p,'groq_client',lambda:fake_groq('{"abstain":true,"answer":"Insufficient evidence.","sources":[]}'))
    result=p.generate('Question',EVIDENCE)
    assert result['provider']=='groq' and not result['grounded'] and result['citations']==[]

def test_no_evidence_no_charge(monkeypatch):
    monkeypatch.setattr(p,'groq_client',lambda:pytest.fail('Do not call paid API without evidence'))
    assert not p.generate('Question',[])['grounded']

def test_status_and_speech_without_key(monkeypatch):
    monkeypatch.delenv('GROQ_API_KEY',raising=False)
    with TestClient(app) as client:
        result=client.get('/api/v1/ai/status').json()
        assert not result['groq_configured'] and 'GROQ_API_KEY' not in json.dumps(result)
        assert client.post('/api/v1/speech/transcribe',files={'file':('test.txt',b'not audio','text/plain')}).status_code==415
        assert client.post('/api/v1/speech/transcribe',files={'file':('test.m4a',b'not audio','audio/mp4')}).status_code==503

def test_two_independent_clients(monkeypatch):
    # Exercise the provider outage even on a clean checkout with no private PDFs.
    monkeypatch.setattr('app.main.search', lambda query, book, chapter: EVIDENCE)
    monkeypatch.setattr(p,'selected_groq_model',lambda:(_ for _ in ()).throw(ConnectionError()))
    def query(_):
        with TestClient(app) as client:
            response=client.post('/api/v1/chat',json={'grade':11,'subject':'Chemistry','textbook':'1yEloqkUnyr8m5bThpJaZH4I2K8ILjJVm','chapter':'1','query':'What is ionization energy?'})
            return response.status_code,response.json(),response.headers
    with ThreadPoolExecutor(max_workers=2) as pool:
        results=list(pool.map(query,range(2)))
    assert all(code==503 and 'detail' in body and headers.get('retry-after') for code,body,headers in results)


def test_quote_typography_does_not_reject_a_real_source():
    evidence=[dict(id='source:1',text='Algorithms are step-by-step procedures for solving problems.')]
    result=p.validate(json.dumps({'answer':'An algorithm solves a problem in steps.','sources':[{'id':'source:1','quote':'algorithms are step\u2011by\u2011step procedures for solving problems.'}]}),evidence)
    assert result['grounded'] and result['citations']==evidence
    with pytest.raises(ValueError):
        p.validate(json.dumps({'answer':'Unsupported','sources':[{'id':'source:1','quote':'Algorithms are random procedures for solving problems.'}]}),evidence)


@pytest.mark.parametrize('language',['Urdu','Roman Urdu','English'])
def test_no_evidence_uses_selected_language_without_paid_call(monkeypatch,language):
    monkeypatch.setattr(p,'groq_client',lambda:pytest.fail('No evidence must not call the provider'))
    result=p.generate('Unknown question',[],language)
    assert result['answer']==p.no_evidence_message(language)
    assert not result['grounded']

def test_urdu_provider_failure_never_reads_raw_english(monkeypatch):
    monkeypatch.setattr(p,'selected_groq_model',lambda:(_ for _ in ()).throw(ConnectionError()))
    result=p.generate('Question',EVIDENCE,'Urdu')
    assert 'Groq' in result['answer'] and 'Ionization' not in result['answer']
    assert not result['grounded']

def test_urdu_generated_abstention_is_localized(monkeypatch):
    monkeypatch.setenv('AI_PROVIDER','groq')
    monkeypatch.setattr(p,'selected_groq_model',lambda:'test-model')
    monkeypatch.setattr(p,'groq_client',lambda:fake_groq('{"abstain":true,"answer":"No supporting evidence.","sources":[]}'))
    result=p.generate('Question',EVIDENCE,'Urdu')
    assert result['answer']==p.no_evidence_message('Urdu')


def test_workflow_uses_real_evidence_and_invalid_steps_are_omitted():
    valid={'answer':'An atom needs energy to lose an electron.','sources':[{'id':'real:12:0','quote':'energy needed to remove one electron'}],'workflow':{'kind':'flow','title':'Electron removal','steps':[{'label':'Supply energy','detail':'Energy is needed.','source_id':'real:12:0'},{'label':'Remove electron','detail':'One electron is removed.','source_id':'real:12:0'}]}}
    result=p.validate(json.dumps(valid),EVIDENCE)
    assert len(result['workflow']['steps'])==2 and result['workflow']['kind']=='flow'
    valid['workflow']['steps'][1]['source_id']='invented'
    result=p.validate(json.dumps(valid),EVIDENCE)
    assert result['grounded'] and result['workflow'] is None
    valid['workflow']['steps'][1]['source_id']=[]
    assert p.validate(json.dumps(valid),EVIDENCE)['workflow'] is None

def test_workflow_narrates_complete_displayed_sections_and_validates_shapes():
    body={'answer':'Introduction.\n1. Supply energy. This is the complete first explanation.\n2. Remove one electron. This is the complete second explanation.','sources':[{'id':'real:12:0','quote':'energy needed to remove one electron'}],'workflow':{'kind':'flow','title':'Electron removal','steps':[{'label':'Energy','detail':'Short label explanation.','answer_section':1,'shape':'input','source_id':'real:12:0'},{'label':'Electron','detail':'Short summary.','answer_section':2,'shape':['invalid'],'source_id':'real:12:0'}]}}
    result=p.validate(json.dumps(body),EVIDENCE)
    assert result['workflow']['steps'][0]['explanation']=='Supply energy. This is the complete first explanation.'
    assert result['workflow']['steps'][0]['shape']=='input'
    assert result['workflow']['steps'][1]['shape']=='process'

def test_english_language_guard_checks_diagram_and_answer_but_keeps_original_sources():
    answer={'answer':'A complete English explanation.','workflow':{'title':'Process','steps':[{'label':'Design','detail':'Draw a plan.','explanation':'Draw a complete plan.'}]},'citations':[{'text':'اصل کتاب'}]}
    assert p.require_response_language(answer,'English') is answer
    answer['workflow']['title']='اردو عنوان'
    with pytest.raises(ValueError,match='response_language_mismatch'):p.require_response_language(answer,'English')
    with pytest.raises(ValueError,match='response_language_mismatch'):p.require_response_language(answer,'Urdu')

def test_urdu_preserves_english_technical_spelling_without_changing_source_quotes():
    result={'answer':'سافٹ ویئر کا ڈیزائن اور ٹیسٹنگ','workflow':{'title':'کوڈنگ','steps':[{'label':'ڈیزائن','detail':'کوڈ لکھیں','explanation':'ڈیٹا بیس بنائیں'}]},'citations':[{'text':'اصل سافٹ ویئر'}]}
    p.require_response_language(result,'Urdu')
    assert result['answer']=='Software کا Design اور Testing'
    assert result['workflow']['steps'][0]['detail']=='Code لکھیں'
    assert result['citations'][0]['text']=='اصل سافٹ ویئر'

def test_visuals_are_bounded_metadata_and_recognize_supported_objects():
    evidence=[dict(EVIDENCE[0],subject='Computer',text='A computer runs programs. An apple is a fruit.')]
    body={'answer':'A computer runs programs. An apple is a fruit.','sources':[{'id':'real:12:0','quote':'A computer runs programs.'}],'workflow':{'kind':'outline','title':'Objects','steps':[{'label':'Computer','detail':'A computer runs programs.','source_id':'real:12:0','visual':{'unsafe':'code'}},{'label':'Apple','detail':'An apple is a fruit.','source_id':'real:12:0','visual':'unknown'}]}}
    result=p.validate(json.dumps(body),evidence)
    assert [s['visual'] for s in result['workflow']['steps']]==['computer','apple']

def test_teaching_scenes_follow_the_step_action_instead_of_repeating_computer():
    labels=['Requirements Gathering','Design','Coding','Testing','Deployment','Maintenance']
    assert [p.teaching_scene(label,'computer') for label in labels]==['requirements','blueprint','code','testing','deployment','maintenance']
    assert p.teaching_scene('Genetic Code','cell')=='cell'
    assert p.teaching_scene('Code of Conduct','book')=='book'

def test_urdu_question_followed_by_english_prose_is_rejected():
    with pytest.raises(ValueError, match='response_language_mismatch'):
        p.require_response_language({'answer':'یہ کہاں ہے؟\nThe evidence states that it is behind the gate.'}, 'Urdu')

def test_noisy_scan_is_not_returned_as_an_answer():
    source={**EVIDENCE[0],'text':'___ || FiguRE 2 ### Ionization = | _'}
    result=p.extractive([source],question='What is ionization?')
    assert not result['grounded'] and source['text'] not in result['answer']

def test_seating_answer_uses_current_source():
    source={**EVIDENCE[0],'text':'Young Mary, Sitting beside the fountain, waved.'}
    result=p.sitting_location('Where does Young Mary sit?', [source], 'English')
    assert result['answer']=='Young Mary sits beside the fountain.'

def test_groq_cooldown_skips_exhausted_model(monkeypatch):
    calls=[]
    class QuotaError(Exception):
        status_code=429
        response=SimpleNamespace(headers={'retry-after':'120'})
    def complete(model,**kwargs):
        calls.append(model)
        if model=='primary':raise QuotaError()
        return object()
    monkeypatch.setattr(p,'COOLDOWNS',{})
    monkeypatch.setattr(p,'groq_models',lambda:['primary','secondary'])
    monkeypatch.setenv('GROQ_RATE_LIMIT_FALLBACK_MODELS','secondary')
    monkeypatch.setattr(p,'groq_client',lambda:SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=complete))))
    for _ in range(2):
        assert p.groq_completion('primary')[1]=='secondary'
    assert calls==['primary','secondary','secondary']

def test_partial_keyword_overlap_cannot_substitute_another_circuit():
    passage={**EVIDENCE[0],'text':'In an RL circuit the resistor dissipates power and the inductor stores energy.'}
    assert not p.extractive([passage],question='In an RC circuit which component dissipates power?')['grounded']


def test_groq_bad_request_tries_another_available_groq_model(monkeypatch):
    calls=[]
    class ModelRequestError(Exception):
        status_code=400
    def complete(model,**kwargs):
        calls.append(model)
        if model=='primary':raise ModelRequestError()
        return object()
    monkeypatch.setattr(p,'COOLDOWNS',{})
    monkeypatch.setattr(p,'groq_models',lambda:['primary','secondary'])
    monkeypatch.setenv('GROQ_RATE_LIMIT_FALLBACK_MODELS','secondary')
    monkeypatch.setattr(p,'groq_client',lambda:SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=complete))))
    assert p.groq_completion('primary')[1]=='secondary'
    assert calls==['primary','secondary']
