import asyncio
import sys
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
import pytest
from app.speech import render_fallback, render_urdu

def test_offline_english_bypasses_network_speech(monkeypatch):
    from app import speech
    if speech.os.name!='nt':pytest.skip('Windows speech')
    monkeypatch.setenv('TUTOR_OFFLINE_ENGLISH','1')
    monkeypatch.setattr(speech,'_AUDIO',{})
    offline=AsyncMock(return_value=b'offline-mp3')
    online=AsyncMock(side_effect=AssertionError('Network speech must not run'))
    monkeypatch.setattr(speech,'render_offline_english',offline)
    monkeypatch.setattr(speech,'render_urdu',online)
    monkeypatch.setattr(speech,'render_fallback',online)
    result=asyncio.run(speech.synthesize(speech.Synthesis(text='Force equals mass times acceleration.',language='English')))
    assert result['voice_engine']=='windows-offline'
    assert offline.await_count==1 and online.await_count==0

def test_long_fallback_preserves_all_text_in_order_with_bounded_chunks():
    text=' '.join(f'word{i}' for i in range(180))
    class Voice:
        def __init__(self,**kwargs):
            self.text=kwargs['text']
            assert len(self.text)<=350
            assert kwargs['lang_check'] is False
        def write_to_fp(self,output):output.write((self.text+' ').encode())
    with patch.dict(sys.modules,{'gtts':SimpleNamespace(gTTS=Voice)}):
        result=asyncio.run(render_fallback(text,'English'))
    assert result.decode().strip()==text

def test_audio_cache_memory_budget_keeps_new_clips_and_evicts_old_ones(monkeypatch):
    from app import speech
    monkeypatch.setattr(speech,'_AUDIO',{})
    monkeypatch.setattr(speech,'_AUDIO_MAX_BYTES',10)
    speech.cache_audio('first',b'123456')
    speech.cache_audio('second',b'abcdef')
    assert 'first' not in speech._AUDIO
    assert speech._AUDIO['second'][1]==b'abcdef'
    assert speech.speech_capacity()['audio_cache_bytes']==6

def test_edge_failure_opens_short_circuit_and_next_turn_uses_fallback(monkeypatch):
    from app import speech
    monkeypatch.setattr(speech,'_AUDIO',{})
    monkeypatch.setattr(speech,'_EDGE_RETRY_AT',0)
    edge=AsyncMock(side_effect=TimeoutError())
    fallback=AsyncMock(return_value=b'complete-audio')
    monkeypatch.setattr(speech,'render_urdu',edge);monkeypatch.setattr(speech,'render_fallback',fallback)
    async def run():
        a=await speech.synthesize(speech.Synthesis(text='First explanation',language='English'))
        b=await speech.synthesize(speech.Synthesis(text='دوسری وضاحت',language='Urdu'))
        assert a['voice_engine']==b['voice_engine']=='fallback'
    asyncio.run(run())
    assert edge.await_count==1 and fallback.await_count==2

def test_urdu_voice_retries_transient_disconnect_without_returning_partial_audio():
    attempts=[]
    class Voice:
        def __init__(self,text,voice,rate,**kwargs):
            assert voice=='ur-PK-AsadNeural'
            assert rate=='+10%'
            attempts.append(text)
        async def stream(self):
            if len(attempts)==1:
                yield {'type':'audio','data':b'partial'}
                raise ConnectionError('transient')
            yield {'type':'audio','data':b'complete'}
    with patch.dict(sys.modules,{'edge_tts':SimpleNamespace(Communicate=Voice)}),patch('app.speech.asyncio.sleep',new=AsyncMock()):
        assert asyncio.run(render_urdu('وضاحت'))==b'complete'
    assert len(attempts)==2

def test_urdu_voice_failure_has_bounded_retries():
    attempts=[]
    class Voice:
        def __init__(self,*args,**kwargs):attempts.append(1)
        async def stream(self):
            if False:yield None
            raise ConnectionError('offline')
    with patch.dict(sys.modules,{'edge_tts':SimpleNamespace(Communicate=Voice)}),patch('app.speech.asyncio.sleep',new=AsyncMock()):
        with pytest.raises(ConnectionError):asyncio.run(render_urdu('وضاحت'))
    assert len(attempts)==4

def test_punjabi_voice_passes_gurmukhi_to_the_punjabi_synthesizer():
    text = 'ਇਹ ਇੱਕ ਉਦਾਹਰਨ ਹੈ।'

    class Voice:
        def __init__(self, **kwargs):
            assert kwargs['text'] == text
            assert kwargs['lang'] == 'pa'

        def write_to_fp(self, output):
            output.write(b'punjabi-audio')

    with patch.dict(sys.modules, {'gtts': SimpleNamespace(gTTS=Voice)}):
        assert asyncio.run(render_fallback(text, 'Punjabi')) == b'punjabi-audio'
