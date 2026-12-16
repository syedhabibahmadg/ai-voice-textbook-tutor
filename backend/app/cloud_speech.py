"""Azure REST speech adapter; credentials never leave the backend."""
import asyncio
import os
import re
from xml.sax.saxutils import escape
import httpx

async def synthesize_cloud(text,language):
    key=os.getenv('AZURE_SPEECH_KEY','').strip()
    region=os.getenv('AZURE_SPEECH_REGION','').strip()
    if not key or not re.fullmatch(r'[a-z0-9-]+',region):raise ValueError('Azure speech configuration missing')
    locale,voice={'Urdu':('ur-PK','ur-PK-AsadNeural'),'Punjabi':('pa-IN','pa-IN-OjasNeural')}.get(language,('en-US','en-US-GuyNeural'))
    rate='+10%' if language=='Urdu' else '+0%'
    ssml=f'<speak version="1.0" xml:lang="{locale}"><voice name="{voice}"><prosody rate="{rate}">{escape(text)}</prosody></voice></speak>'
    async with httpx.AsyncClient(timeout=httpx.Timeout(30,connect=5)) as client:
        for attempt in range(2):
            response=await client.post(f'https://{region}.tts.speech.microsoft.com/cognitiveservices/v1',content=ssml.encode(),headers={'Ocp-Apim-Subscription-Key':key,'Content-Type':'application/ssml+xml','X-Microsoft-OutputFormat':'audio-24khz-48kbitrate-mono-mp3','User-Agent':'TutorStudio'})
            if response.status_code in (429,502,503,504) and attempt==0:
                try:delay=float(response.headers.get('retry-after','1'))
                except ValueError:delay=1
                if 0<=delay<=5:
                    await asyncio.sleep(delay);continue
            # Do not expose upstream request headers (subscription key) in errors.
            if response.status_code!=200:raise RuntimeError(f'Cloud speech status {response.status_code}')
            if not response.content or 'audio/' not in response.headers.get('content-type',''):raise RuntimeError('Cloud speech returned invalid audio')
            return response.content
