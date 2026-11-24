import asyncio
import sys
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
import pytest
from app.speech import render_urdu

def test_urdu_voice_retries_transient_disconnect_without_returning_partial_audio():
    attempts=[]
    class Voice:
        def __init__(self,text,voice,rate):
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
    assert len(attempts)==3
