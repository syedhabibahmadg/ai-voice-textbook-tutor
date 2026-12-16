import pytest
from app import providers
from app.pilot_accounts import credential

def test_fixed_group_selects_only_its_credential(monkeypatch):
 monkeypatch.setenv('GROQ_API_KEY','primary-test');monkeypatch.setenv('GROQ_API_KEY_GROUP_B','group-b-test');monkeypatch.setenv('GROQ_API_KEY_GROUP_C','group-c-test')
 for group,expected in [('A','primary-test'),('B','group-b-test'),('C','group-c-test')]:
  monkeypatch.setenv('TUTOR_PILOT_GROUP',group);assert credential()==expected

def test_rate_limit_never_switches_keys(monkeypatch):
 class Limited(Exception):status_code=429
 monkeypatch.delenv('TUTOR_PILOT_GROUP',raising=False)
 monkeypatch.setenv('GROQ_API_KEY_SECONDARY','standby-test')
 monkeypatch.setattr(providers,'groq_client',lambda:'primary-client')
 monkeypatch.setattr(providers,'_shared_groq_client',lambda *a:pytest.fail('Quota denial must not switch credentials'))
 with pytest.raises(Limited):providers.groq_request(lambda client:(_ for _ in ()).throw(Limited()))

def test_explicit_group_does_not_fallback_even_on_auth_failure(monkeypatch):
 class Invalid(Exception):status_code=401
 monkeypatch.setenv('TUTOR_PILOT_GROUP','B');monkeypatch.setenv('GROQ_API_KEY_SECONDARY','standby-test')
 monkeypatch.setattr(providers,'groq_client',lambda:'group-b-client')
 monkeypatch.setattr(providers,'_shared_groq_client',lambda *a:pytest.fail('Group must remain isolated'))
 with pytest.raises(Invalid):providers.groq_request(lambda client:(_ for _ in ()).throw(Invalid()))

def test_quota_wait_stays_on_same_account_and_obeys_reset(monkeypatch):
 class Limited(Exception):status_code=429
 clock=[100.0];calls=[]
 monkeypatch.setenv('CLASSROOM_GROQ_WAIT_SECONDS','5')
 monkeypatch.setattr(providers.time,'monotonic',lambda:clock[0])
 monkeypatch.setattr(providers.time,'sleep',lambda seconds:clock.__setitem__(0,clock[0]+seconds))
 monkeypatch.setattr(providers,'COOLDOWNS',{'model':102})
 def attempt(model,**kwargs):
  calls.append(model)
  if len(calls)==1:raise Limited()
  assert clock[0]>=102
  return 'response',model
 monkeypatch.setattr(providers,'_groq_completion_attempt',attempt)
 assert providers.groq_completion('model')==('response','model')
 assert calls==['model','model']
