"""Keep opening, teaching sections and recap separate for display and narration."""
import re

NUMBER=r'^\s*(?:(?:\*\*)?\d+[.)۔]\s*)+'
ENDING=r'(?im)^\s*(?:#{1,6}\s*)?(?:\*\*)?(?:Conclusion|Summary|Recap|In conclusion|To sum up|خلاصہ(?: کلام)?|نتیجہ|Khulasa|Nateeja|Natija)(?:\*\*)?\s*(?:[:：,]\s*(?:\*\*)?\s*|(?:\n|$))'

def step_label(text):return re.sub(NUMBER,'',text).strip().strip('*').strip()

def split_lesson(text):
    closing=re.search(ENDING,text)
    conclusion=text[closing.end():].strip() if closing else ''
    body=text[:closing.start()].rstrip() if closing else text
    parts=re.split(r'(?m)^\s*(?:\*\*)?(\d+)[.)۔]\s*',body)
    return parts[0].strip(),{int(parts[i]):parts[i+1].strip() for i in range(1,len(parts)-1,2)},conclusion

def matches_label(label,section):
    stop={'the','and','of','a','an','in','to','کا','کی','کے','اور','کو','میں','سے','ہے'}
    words={w for w in re.findall(r'\w+',step_label(label).casefold()) if w not in stop}
    heading=section.split('\n',1)[0].casefold()
    return bool(words) and len(words & set(re.findall(r'\w+',heading)))>=max(1,len(words)*.6)

def paragraph(value):
    if not isinstance(value,str):return ''
    value=re.sub(r'(?im)^\s*(?:#{1,6}\s*)?(?:\*\*)?(?:Introduction|Conclusion|Summary|Recap|تعارف|خلاصہ|نتیجہ|Khulasa|Natija)(?:\*\*)?\s*[:：]?\s*(?:\n|$)','',value)
    return re.sub(r'\s*\n\s*',' ',value).strip()[:2400]

def first_sentence(text):
    text=step_label(text).replace('**','').strip()
    return re.split(r'(?<=[.!?۔])\s+',text)[0][:700]

def organize_lesson(data,workflow,language):
    opening,_,closing=split_lesson(data['answer'])
    intro=paragraph(data.get('introduction')) or paragraph(opening)
    conclusion=paragraph(data.get('conclusion')) or paragraph(closing)
    first=first_sentence(workflow['steps'][0]['detail']);last=first_sentence(workflow['steps'][-1]['detail'])
    if not intro:
        intro={'Urdu':f"آئیے {workflow['title']} کو آسان الفاظ میں سمجھیں۔ {first}",'Roman Urdu':f"Aaiye {workflow['title']} ko asaan alfaaz mein samjhein. {first}",'Punjabi':f"ਆਓ {workflow['title']} ਨੂੰ ਸੌਖੇ ਸ਼ਬਦਾਂ ਵਿੱਚ ਸਮਝੀਏ। {first}"}.get(language,f"Let's understand {workflow['title']}. {first}")
    if not conclusion:
        recap=' '.join(dict.fromkeys([first,last]))
        conclusion={'Urdu':'خلاصہ یہ ہے کہ ','Roman Urdu':'Khulasa yeh hai ke ','Punjabi':'ਸਾਰ ਇਹ ਹੈ ਕਿ '}.get(language,'To recap, ')+recap
    workflow.update(introduction=intro,conclusion=conclusion,complete_sections=True)
    sections=[]
    for i,step in enumerate(workflow['steps']):
        step['label']=step_label(step['label'])[:100]
        sections.append(f"{i+1}. {step['label']}\n{step['explanation']}")
    closing_label={'Urdu':'خلاصہ','Roman Urdu':'Khulasa','Punjabi':'ਸਾਰ'}.get(language,'Conclusion')
    return intro+'\n\n'+'\n\n'.join(sections)+'\n\n'+closing_label+'\n'+conclusion
