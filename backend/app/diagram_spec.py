"""Bounded declarative scenes; never accept SVG, executable code or arbitrary styles."""
import math
import re

ROLES={'input','process','result','context'}
SHAPES={'rect','ellipse','triangle','icon','atom','text','anchor'}
ICONS={'computer','apple','atom','cell','plant','circuit','book','bulb','requirements','analysis','blueprint','code','testing','deployment','maintenance','database','network','leaf','seed','dna','mitosis','heart','neuron','photosynthesis','respiration','molecule','bond','reaction','beaker','periodic','force','motion','wave','lens','magnet','energy','triangle','fraction','numberline','sentence','story','comparison','light_reaction','calvin_cycle','covalent_share','ionic_transfer','polar_bond'}

def text(value,limit=120):
    if not isinstance(value,str) or re.search(r'[\x00-\x08\x0b-\x1f<>]',value):raise ValueError('scene_text')
    return value.strip()[:limit]

def number(value,lo,hi):
    if type(value) not in (int,float) or not math.isfinite(value) or not lo<=value<=hi:raise ValueError('scene_number')
    return value

def validate_spec(raw,steps,sources,question=''):
    if not isinstance(raw,dict):raise ValueError('scene_missing')
    parts=raw.get('parts');arrows=raw.get('arrows',[])
    if not isinstance(parts,list) or not 1<=len(parts)<=18 or not isinstance(arrows,list) or len(arrows)>24:raise ValueError('scene_size')
    evidence=question+' '+' '.join(str(s.get('text','')) for s in sources.values())
    evidence_numbers={str(float(n)) for n in re.findall(r'(?<!\w)\d+(?:\.\d+)?',evidence)}
    output=[];ids={}
    for part in parts:
        if not isinstance(part,dict):raise ValueError('scene_part')
        ident=part.get('id')
        if not isinstance(ident,str) or not re.fullmatch(r'[a-zA-Z][a-zA-Z0-9_-]{0,31}',ident) or ident in ids:raise ValueError('scene_id')
        index=part.get('step')
        if type(index) is not int or not 1<=index<=len(steps):raise ValueError('scene_step')
        shape=part.get('shape','rect');role=part.get('role','context')
        if shape not in SHAPES or role not in ROLES:raise ValueError('scene_shape')
        x=number(part.get('x'),0,100);y=number(part.get('y'),0,100)
        w=number(part.get('w',20),4,94);h=number(part.get('h',15),4,94)
        if x+w>100 or y+h>100:raise ValueError('scene_bounds')
        source=part.get('source_id',steps[index-1]['source_id'])
        if source not in sources:raise ValueError('scene_source')
        label=text(part.get('label',''))
        if not label and shape!='anchor':raise ValueError('scene_label')
        icon=part.get('icon')
        if shape=='icon' and icon not in ICONS:raise ValueError('scene_icon')
        value=dict(id=ident,step=index,shape=shape,role=role,x=x,y=y,w=w,h=h,label=label,source_id=source)
        if icon in ICONS:value['icon']=icon
        sides=part.get('sides')
        if shape=='triangle' and sides is not None:
            if not isinstance(sides,list) or len(sides)!=3:raise ValueError('scene_triangle')
            sides=[number(v,.000001,1e9) for v in sides]
            if any(str(float(v)) not in evidence_numbers for v in sides) or sum(sides)<=2*max(sides):raise ValueError('scene_triangle_values')
            value.update(sides=sides,unit=text(part.get('unit',''),10))
        ids[ident]=value;output.append(value)
    links=[]
    for arrow in arrows:
        if not isinstance(arrow,dict):raise ValueError('scene_arrow')
        a=arrow.get('from');b=arrow.get('to');index=arrow.get('step')
        if a not in ids or b not in ids or a==b or type(index) is not int or not 1<=index<=len(steps):raise ValueError('scene_link')
        if index<max(ids[a]['step'],ids[b]['step']):raise ValueError('scene_future_link')
        direction=arrow.get('direction','forward');kind=arrow.get('kind','relation');role=arrow.get('role','process')
        if direction not in ['forward','both','none'] or kind not in ['relation','flow','force'] or role not in ROLES:raise ValueError('scene_direction')
        value={'from':a,'to':b,'step':index,'label':text(arrow.get('label',''),70),'direction':direction,'kind':kind,'role':role}
        if kind=='force':
            magnitude=number(arrow.get('value'),.000001,1e9)
            if str(float(magnitude)) not in evidence_numbers:raise ValueError('scene_unverified_value')
            value.update(value=magnitude,unit=text(arrow.get('unit','N'),12))
            if ids[b]['shape']!='anchor':raise ValueError('scene_force_anchor')
        links.append(value)
    # Reject crowded boxes rather than covering one label with another.
    visible=[p for p in output if p['shape']!='anchor']
    for i,a in enumerate(visible):
        for b in visible[i+1:]:
            overlap=max(0,min(a['x']+a['w'],b['x']+b['w'])-max(a['x'],b['x']))*max(0,min(a['y']+a['h'],b['y']+b['h'])-max(a['y'],b['y']))
            if overlap>.18*min(a['w']*a['h'],b['w']*b['h']):raise ValueError('scene_overlap')
    result={'version':1,'parts':output,'arrows':links}
    quiz=raw.get('quiz')
    if isinstance(quiz,dict) and quiz.get('target') in ids:
        result['quiz']={'prompt':text(quiz.get('prompt',''),160),'answer':text(quiz.get('answer',''),240),'target':quiz['target']}
    return result

def fallback_spec(workflow,language='English'):
    steps=workflow['steps'];count=len(steps)
    if count>12:return None
    columns=2 if count>3 else 1;rows=math.ceil(count/columns);cell=88/rows
    parts=[];arrows=[]
    for i,step in enumerate(steps):
        # Snake layout avoids diagonals running through earlier boxes.
        row=i//columns;col=(i%columns if row%2==0 else columns-1-i%columns)
        icon=step.get('scene',step.get('visual','none'))
        formula=step.get('formula')
        parts.append(dict(id=f'p{i}',step=i+1,x=7+col*47,y=6+row*cell,w=39 if columns==2 else 86,h=cell-8,shape='icon' if icon in ICONS and not formula else 'rect',icon=icon if icon in ICONS else None,role='input' if i==0 else 'result' if i==count-1 else 'process',label=(formula or step['label'])[:120],source_id=step['source_id']))
        if i and workflow.get('kind')=='flow':arrows.append({'from':f'p{i-1}','to':f'p{i}','step':i+1,'label':'','direction':'forward','kind':'flow','role':'process'})
    final=parts[-1]
    quiz={'prompt':{'Urdu':'آخر میں کیا سمجھ آیا؟ پہلے خود جواب سوچیں۔','Roman Urdu':'Aakhir mein kya samajh aaya? Pehle khud jawab sochein.'}.get(language,'What did we learn at the end? Think before revealing.'),'answer':steps[-1]['detail'][:240],'target':final['id']}
    return {'version':1,'parts':parts,'arrows':arrows,'quiz':quiz}

def attach_scene(workflow,raw,sources,language='English',question=''):
    try:
        spec=validate_spec(raw,workflow['steps'],sources,question);origin='generated'
    except (ValueError,TypeError,KeyError):
        spec=fallback_spec(workflow,language);origin='fallback'
    if not spec:return
    workflow['diagram']=spec
    workflow['diagram_source']=origin
    for index,step in enumerate(workflow['steps']):
        content=step.get('explanation') or step['detail']
        chunks=re.split(r'(?<=[.!?۔])\s+|\n+',content)
        chunks=[chunk.strip() for chunk in chunks if chunk.strip()]
        candidates=[p for p in spec['parts'] if p['step']<=index+1 and p['shape']!='anchor']
        introduced=[p for p in candidates if p['step']==index+1]
        cues=[]
        for chunk in chunks:
            words=set(re.findall(r'\w+',chunk.casefold()))
            scored=[(len(words & set(re.findall(r'\w+',(p['label']+' '+' '.join(str(v) for v in p.get('sides',[]))).casefold()))),p['id']) for p in candidates]
            best=max((v for v,_ in scored),default=0)
            targets=([ident for score,ident in scored if score==best][:4] if best else [p['id'] for p in (introduced or candidates[-2:])])
            cues.append({'text':chunk,'targets':targets})
        step['cues']=cues or [{'text':content,'targets':[p['id'] for p in candidates]}]


DIAGRAM_INSTRUCTIONS = """For a visual lesson also return top-level diagram, a small structured JSON scene, NOT SVG/HTML/code. Build ONE spatial diagram progressively, not a separate icon for every point. Reuse existing parts across later explanations. Use 3-9 meaningful parts (maximum 18) and only supported labeled relationships (maximum 24 arrows). Schema: {"version":1,"parts":[{"id":"leaf","label":"short localized text","shape":"icon","icon":"leaf","role":"process","x":35,"y":35,"w":30,"h":28,"step":1,"source_id":"exact evidence ID"}],"arrows":[{"from":"sun","to":"leaf","label":"light energy","step":2,"direction":"forward","kind":"relation","role":"input"}],"quiz":{"prompt":"one short learning question","answer":"evidence-supported answer","target":"part ID"}}. Coordinates are percentages of a 360 by 500 board; x/y are top-left, w/h are sizes, all 0..100 with x+w and y+h <=100. Leave gaps between parts and for arrow labels; never overlap boxes. Shapes: rect,ellipse,triangle,icon,atom,text,anchor. Icon must be one of the supported scene/visual names already described. Use atom as a circle with an element label when explicitly supported. Roles: input (blue), process (amber), result (green), context (purple). Roles determine colors; do not supply styles or paths. Steps are ONE-BASED numbered teaching sections; a part appears once at its first relevant step, and an arrow must not appear before either endpoint. Arrow direction forward/both/none; use none for comparison relationships without causation. Keep labels concise in the selected reply language, retain original chemical formulas and technical terms. Biology: arrange supported inputs such as sunlight, CO2 and water around the plant, with supported products leaving it, using labeled arrows. Chemistry: actual given reactants/products and bonds, not decorative molecules with invented atom counts. Physics: labeled forces/waves/circuits as relevant; for a force arrow use kind force, from body to an invisible anchor part, positive value and unit copied from question/evidence. The renderer scales force lengths relative to values with the same unit. Never invent a force value. Math: actual given numbers beside triangle sides or equation transformations. A triangle part may provide sides:[base,left,right] and unit, using only positive given values satisfying the triangle inequality; geometry and side labels are computed from these values. English: actual quoted sentence parts (subject/verb/object) in separate parts with meaningful roles; only use a sentence supported by evidence or supplied in the question. Use one optional short tap-to-reveal learning question tied to a real part. If no factual scene is appropriate, omit diagram; the server will retain an ordinary teaching layout. Never invent facts, yes/no branches or values for decoration."""
