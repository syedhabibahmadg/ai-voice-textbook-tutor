import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from fastapi import APIRouter, File, Form, HTTPException, UploadFile, Query
from typing import Literal
from .demo_questions import demo_asset
from .providers import groq_client, groq_models, GATE

router=APIRouter(prefix='/api/v1/speech')
LIMIT=20*1024*1024

@router.post('/transcribe')
def transcribe(file: UploadFile=File(...), language: str=Form('auto'), start_seconds: float=Form(0,ge=0,le=600)):
    if language not in ['auto','en','ur']:
        raise HTTPException(422,'Language must be auto, en or ur')
    suffix=Path(file.filename or '').suffix.lower()
    if suffix not in ['.m4a','.mp4','.mp3','.wav','.webm','.ogg']:
        raise HTTPException(415,'Unsupported audio file type')
    if not os.getenv('GROQ_API_KEY'):
        raise HTTPException(503,'Groq transcription is not configured on this server. Use text input.')
    if not shutil.which('ffprobe'):
        raise HTTPException(503,'Audio validation requires ffprobe on the server PATH.')
    if not GATE.acquire(blocking=False):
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
                response=groq_client().audio.transcriptions.create(file=audio,model=model,**({'language':language} if language!='auto' else {}))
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
import hashlib
import time

class Synthesis(BaseModel):
    text: str=Field(min_length=1,max_length=6000)
    language: str=Field(default='Urdu',pattern='^(Urdu|English|Roman Urdu)$')

_AUDIO={}
_TTS_GATE=asyncio.Semaphore(2)
URDU_RATE='+10%'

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
    for attempt in range(3):
        try:
            result=bytearray()
            async for part in edge_tts.Communicate(text,voice,rate=rate).stream():
                if part['type']=='audio':result.extend(part['data'])
            if not result:raise ValueError('No audio')
            return bytes(result)
        except Exception:
            if attempt==2:raise
            await asyncio.sleep(0.5*(2**attempt))

@router.post('/synthesize')
async def synthesize(q:Synthesis):
    voice='ur-PK-AsadNeural' if q.language=='Urdu' else 'en-US-GuyNeural'
    rate=URDU_RATE if q.language=='Urdu' else '+0%'
    key=hashlib.sha256((voice+'|'+rate+'|'+q.text).encode()).hexdigest()
    now=time.monotonic()
    for old in list(_AUDIO):
        if now-_AUDIO[old][0]>600:del _AUDIO[old]
    if key not in _AUDIO:
        try:
            async with _TTS_GATE:
                # Transient voice-provider disconnects should not abort an entire lesson.
                # Keep the total render budget below the mobile request's 20-second timeout.
                audio=await asyncio.wait_for(render_urdu(q.text,voice,rate),timeout=18)
            if len(_AUDIO)>=24:_AUDIO.pop(next(iter(_AUDIO)))
            _AUDIO[key]=(now,audio)
        except Exception:raise HTTPException(503,'Voice service unavailable. Retry; the text answer is available.')
    return {'audio_url':'/api/v1/speech/audio/'+key,'voice':voice,'rate':rate}

@router.get('/audio/{key}')
def voice_audio(key:str):
    item=_AUDIO.get(key)
    if not item or time.monotonic()-item[0]>600:raise HTTPException(404,'Audio expired')
    return Response(item[1],media_type='audio/mpeg',headers={'Cache-Control':'private, max-age=300'})
