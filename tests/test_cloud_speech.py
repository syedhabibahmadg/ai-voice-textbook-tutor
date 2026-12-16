import asyncio
import httpx
import pytest
from app import cloud_speech

def test_cloud_audio_escapes_student_text_and_returns_mp3(monkeypatch):
    monkeypatch.setenv('AZURE_SPEECH_KEY','test-secret')
    monkeypatch.setenv('AZURE_SPEECH_REGION','eastus')
    original=httpx.AsyncClient
    async def handle(request):
        assert b'A &lt; B &amp; C' in request.content
        assert request.headers['Ocp-Apim-Subscription-Key']=='test-secret'
        return httpx.Response(200,content=b'audio',headers={'content-type':'audio/mpeg'})
    monkeypatch.setattr(cloud_speech.httpx,'AsyncClient',lambda **kw:original(transport=httpx.MockTransport(handle),**kw))
    assert asyncio.run(cloud_speech.synthesize_cloud('A < B & C','English'))==b'audio'

def test_missing_cloud_credentials_fail_before_network(monkeypatch):
    monkeypatch.delenv('AZURE_SPEECH_KEY',raising=False)
    with pytest.raises(ValueError):asyncio.run(cloud_speech.synthesize_cloud('Hello','English'))
