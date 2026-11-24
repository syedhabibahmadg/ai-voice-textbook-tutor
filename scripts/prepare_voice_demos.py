"""Prepare reusable input audio once. Run with PYTHONPATH=backend."""
import asyncio
from app.demo_questions import QUESTIONS,demo_asset
from app.speech import render_urdu

async def main():
    gate=asyncio.Semaphore(2)
    async def prepare(subject,grade,language,text):
        path=demo_asset(subject,grade,language)
        if path.is_file():return
        async with gate:
            audio=await asyncio.wait_for(render_urdu(text,'ur-PK-AsadNeural' if language=='Urdu' else 'en-US-GuyNeural','+10%' if language=='Urdu' else '+0%'),timeout=60)
            path.parent.mkdir(parents=True,exist_ok=True)
            temporary=path.with_suffix('.part');temporary.write_bytes(audio);temporary.replace(path)
            print(f'Ready: {grade} {subject} {language}',flush=True)
    results=await asyncio.gather(*(prepare(subject,grade,language,pair[i]) for grade,subjects in QUESTIONS.items() for subject,pair in subjects.items() for i,language in enumerate(['English','Urdu'])),return_exceptions=True)
    failures=sum(isinstance(item,BaseException) for item in results)
    if failures:raise SystemExit(f'{failures} samples unavailable; rerun to resume remaining samples.')

if __name__=='__main__':asyncio.run(main())
