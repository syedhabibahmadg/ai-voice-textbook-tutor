import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from fastapi import APIRouter, File, Form, HTTPException, UploadFile, Query
from typing import Literal
from .demo_questions import demo_asset
from .providers import groq_client, groq_models, groq_request
import threading
GATE=threading.BoundedSemaphore(2)

router=APIRouter(prefix='/api/v1/speech')
LIMIT=20*1024*1024
STT_VOCABULARY='Textbook vocabulary: photosynthesis, chlorophyll, Calvin cycle, light-dependent reactions, bacteria, microscopy, covalent bond, ionic bond, electron sharing, Newton, force, mass, acceleration, vectors, software development life cycle, SDLC, GUI, requirements, analysis, testing, equation, triangle, subject, verb, object. Preserve scientific terms and names.'

@router.post('/transcribe')
def transcribe(file: UploadFile=File(...), language: str=Form('auto'), start_seconds: float=Form(0,ge=0,le=600)):
    if language not in ['auto','en','ur','pa']:
        raise HTTPException(422,'Language must be auto, en, ur or pa')
    suffix=Path(file.filename or '').suffix.lower()
    if suffix not in ['.m4a','.mp4','.mp3','.wav','.webm','.ogg']:
        raise HTTPException(415,'Unsupported audio file type')
    if not os.getenv('GROQ_API_KEY'):
        raise HTTPException(503,'Groq transcription is not configured on this server. Use text input.')
    if not shutil.which('ffprobe'):
        raise HTTPException(503,'Audio validation requires ffprobe on the server PATH.')
    if not GATE.acquire(timeout=15):
        raise HTTPException(429,'AI server busy. Please retry shortly.')
    try:
        with tempfile.TemporaryDirectory(prefix='tutor-audio-') as directory:
            path=Path(directory)/('question'+suffix)
            size=0
            with path.open('wb') as out:
                while chunk:=file.file.read(65536):
                    size+=len(chunk)
                    if size>LIMIT:
                        raise HTTPException(413,'Audio exceeds the 20 MiB upload limit')
                    out.write(chunk)
            if not size:
                raise HTTPException(422,'Audio file is empty')
            try:
                probe=subprocess.run(['ffprobe','-v','error','-show_entries','format=duration:stream=codec_type','-of','json',str(path)],capture_output=True,text=True,timeout=10,check=True)
                info=json.loads(probe.stdout)
                duration=float(info['format']['duration'])
                if duration<=0 or duration>600 or not any(s['codec_type']=='audio' for s in info['streams']):
                    raise ValueError('Invalid audio duration')
            except Exception:
                raise HTTPException(422,'Invalid audio or duration exceeds 600 seconds')
            if start_seconds:
                if start_seconds>=duration-0.05:raise HTTPException(422,'Speech start must be inside the recording')
                if not shutil.which('ffmpeg'):raise HTTPException(503,'Speech interruption requires ffmpeg on the server PATH.')
                clipped=Path(directory)/'speech.wav'
                try:subprocess.run(['ffmpeg','-v','error','-ss',str(start_seconds),'-i',str(path),'-vn','-ac','1','-ar','16000',str(clipped)],capture_output=True,timeout=10,check=True)
                except Exception:raise HTTPException(422,'Could not isolate the new spoken question')
                path=clipped
            model=os.getenv('GROQ_STT_MODEL','whisper-large-v3')
            if model not in groq_models():
                raise HTTPException(503,'Configured speech model is unavailable')
            with path.open('rb') as audio:
                def send(client):
                    audio.seek(0)
                    return client.audio.transcriptions.create(file=audio,model=model,prompt=STT_VOCABULARY,**({'language':language} if language!='auto' else {}))
                response=groq_request(send)
            return {'text':response.text,'provider':'groq','model':model,'duration_seconds':duration,'language':language}
    except HTTPException:
        raise
    except Exception as exc:
        code=getattr(exc,'status_code',None)
        raise HTTPException(429 if code==429 else 503,'Transcription provider unavailable. Please retry or type the question.')
    finally:
        file.file.close()
        GATE.release()

from pydantic import BaseModel, Field
from fastapi.responses import Response, FileResponse
import asyncio
try:
    from asyncio import timeout as async_timeout
except ImportError:  # Python 3.10 supported by setup_server.bat
    from async_timeout import timeout as async_timeout
import hashlib
import time

class Synthesis(BaseModel):
    text: str=Field(min_length=1,max_length=6000)
    language: str=Field(default='Urdu',pattern='^(Urdu|English|Roman Urdu|Punjabi)$')

_AUDIO={}
_TTS_ACTIVE=max(1,min(4,int(os.getenv('CLASSROOM_TTS_ACTIVE','2'))))
_TTS_GATE=asyncio.Semaphore(_TTS_ACTIVE)
_TTS_SLOTS=asyncio.Semaphore(12)
_AUDIO_MAX_BYTES=64*1024*1024
_AUDIO_MAX_ITEMS=96
_EDGE_RETRY_AT=0.0
URDU_RATE='+10%'

def speech_capacity():
    return {'synthesis_active_limit':_TTS_ACTIVE,'synthesis_total_slots':12,
            'audio_cache_items':len(_AUDIO),'audio_cache_bytes':sum(len(item[1]) for item in _AUDIO.values()),
            'audio_cache_byte_limit':_AUDIO_MAX_BYTES,'edge_circuit_open':time.monotonic()<_EDGE_RETRY_AT}

def cache_audio(key,audio,engine='edge'):
    if len(audio)>_AUDIO_MAX_BYTES:raise ValueError('Audio cache item exceeds memory budget')
    _AUDIO.pop(key,None)
    while _AUDIO and (len(_AUDIO)>=_AUDIO_MAX_ITEMS or sum(len(item[1]) for item in _AUDIO.values())+len(audio)>_AUDIO_MAX_BYTES):
        _AUDIO.pop(next(iter(_AUDIO)))
    _AUDIO[key]=(time.monotonic(),audio,engine)

@router.get('/demo-question')
def demo_question(subject:Literal['Computer','Biology','Chemistry','Physics','English','Math']|None=None,grade:int=Query(11,ge=11,le=12),language:Literal['English','Urdu']='Urdu'):
    if subject is None:path=Path(__file__).resolve().parents[1]/'assets'/'demo-question.mp3'
    else:
        try:path=demo_asset(subject,grade,language)
        except ValueError:raise HTTPException(404,'No sample question for this subject and class.')
    if not path.is_file():raise HTTPException(404,'Sample question is not installed on this server.')
    return FileResponse(path,media_type='audio/mpeg',headers={'Cache-Control':'public, max-age=3600'})

async def render_urdu(text:str,voice='ur-PK-AsadNeural',rate=URDU_RATE):
    import edge_tts
    for attempt in range(4):
        try:
            result=bytearray()
            async for part in edge_tts.Communicate(text,voice,rate=rate,connect_timeout=10,receive_timeout=20).stream():
                if part['type']=='audio':result.extend(part['data'])
            if not result:raise ValueError('No audio')
            return bytes(result)
        except Exception:
            if attempt==3:raise
            await asyncio.sleep(0.5*(2**attempt))

async def render_fallback(text,language):
    def render(chunk):
        from gtts import gTTS
        from io import BytesIO
        output=BytesIO()
        gTTS(text=chunk,lang={'Urdu':'ur','Punjabi':'pa'}.get(language,'en'),lang_check=False,timeout=(3,8)).write_to_fp(output)
        audio=output.getvalue()
        if not audio:raise ValueError('Empty fallback audio')
        return audio
    # gTTS makes sequential network calls per small text fragment. Bound each
    # batch and preserve its original order when joining independently encoded MP3s.
    chunks=[]
    while len(text)>350:
        cut=text.rfind(' ',0,350)
        if cut<1:cut=350
        chunks.append(text[:cut]);text=text[cut:].lstrip()
    if text:chunks.append(text)
    gate=asyncio.Semaphore(3)
    async def part(chunk):
        async with gate:
            for attempt in range(2):
                try:return await asyncio.to_thread(render,chunk)
                except Exception:
                    if attempt:raise
                    await asyncio.sleep(.5)
    return b''.join(await asyncio.gather(*(part(chunk) for chunk in chunks)))

async def render_offline_english(text):
    if os.name!='nt':raise RuntimeError('Offline English voice needs Windows')
    def render():
        with tempfile.TemporaryDirectory() as directory:
            folder=Path(directory);(folder/'text.txt').write_text(text,encoding='utf-8')
            from .offline_speech import worker
            worker.render(folder/'text.txt',folder/'voice.wav')
            subprocess.run(['ffmpeg','-v','error','-i',str(folder/'voice.wav'),'-codec:a','libmp3lame','-b:a','64k',str(folder/'voice.mp3')],check=True,capture_output=True,timeout=15,creationflags=subprocess.CREATE_NO_WINDOW)
            return (folder/'voice.mp3').read_bytes()
    return await asyncio.to_thread(render)

@router.post('/synthesize')
async def synthesize(q:Synthesis):
    global _EDGE_RETRY_AT
    voice={'Urdu':'ur-PK-AsadNeural','Punjabi':'pa-Gurmukhi'}.get(q.language,'en-US-GuyNeural')
    rate=URDU_RATE if q.language=='Urdu' else '+0%'
    key=hashlib.sha256((voice+'|'+rate+'|'+q.text).encode()).hexdigest()
    now=time.monotonic()
    for old in list(_AUDIO):
        if now-_AUDIO[old][0]>600:del _AUDIO[old]
    if key not in _AUDIO:
        admitted=False
        try:
            await asyncio.wait_for(_TTS_SLOTS.acquire(),timeout=.2);admitted=True
            async with async_timeout(85):
                async with _TTS_GATE:
                    if key not in _AUDIO:
                        engine='edge'
                        if os.getenv('TUTOR_TTS_PROVIDER')=='azure':
                            from .cloud_speech import synthesize_cloud
                            engine='azure'
                            audio=await synthesize_cloud(q.text,q.language)
                        elif q.language=='English' and os.name=='nt' and os.getenv('TUTOR_OFFLINE_ENGLISH')=='1':
                            engine='windows-offline'
                            audio=await render_offline_english(q.text)
                        elif q.language=='Punjabi' or time.monotonic()<_EDGE_RETRY_AT:
                            engine='fallback'
                            audio=await asyncio.wait_for(render_fallback(q.text,q.language),timeout=40)
                        else:
                            try:
                                audio=await asyncio.wait_for(render_urdu(q.text,voice,rate),timeout=10)
                            except Exception:
                                _EDGE_RETRY_AT=time.monotonic()+60
                                engine='fallback'
                                audio=await asyncio.wait_for(render_fallback(q.text,q.language),timeout=40)
                        cache_audio(key,audio,engine)
        except (TimeoutError, asyncio.TimeoutError):raise HTTPException(503,'Voice queue timed out. Retry shortly.',headers={'Retry-After':'5'})
        except Exception:
            if q.language=='English' and os.name=='nt':
                try:cache_audio(key,await render_offline_english(q.text),'windows-offline')
                except Exception:raise HTTPException(503,'Voice service unavailable. Retry; the text answer is available.',headers={'Retry-After':'5'})
            else:raise HTTPException(503,'Voice service unavailable. Retry; the text answer is available.',headers={'Retry-After':'5'})
        finally:
            if admitted:_TTS_SLOTS.release()
    return {'audio_url':'/api/v1/speech/audio/'+key,'voice':voice,'rate':rate,'voice_engine':_AUDIO[key][2] if len(_AUDIO[key])>2 else 'unknown'}

@router.get('/audio/{key}')
def voice_audio(key:str):
    item=_AUDIO.get(key)
    if not item or time.monotonic()-item[0]>600:raise HTTPException(404,'Audio expired')
    return Response(item[1],media_type='audio/mpeg',headers={'Cache-Control':'private, max-age=300'})
