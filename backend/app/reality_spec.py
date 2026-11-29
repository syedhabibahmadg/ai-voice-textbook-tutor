"""Select bounded real-world teaching animations; numeric inputs must be supplied."""
import re
from .diagram_spec import number,text
KINDS={'weight','force','plant','neuron','bond','organic','wave','grammar','story','balance','triangle','computer','network'}
FIELDS={'mass','gravity','height','force','friction'}

def validate_reality(raw,evidence,question=''):
    if not isinstance(raw,dict) or raw.get('kind') not in KINDS:return None
    kind=raw['kind'];given=question+' '+evidence
    numbers={str(float(n)) for n in re.findall(r'(?<!\w)\d+(?:\.\d+)?',given)}
    values={}
    for key,value in (raw.get('values') or {}).items():
        if key not in FIELDS:raise ValueError('animation_parameter')
        n=number(value,0 if key in ['force','friction'] else .000001,1e6)
        if str(float(n)) not in numbers:raise ValueError('animation_ungiven_value')
        values[key]=n
    result={'kind':kind,'mode':'calculated' if (kind=='weight' and 'mass' in values) or (kind=='force' and {'mass','force'}<=values.keys()) else 'illustrative'}
    if values:result['values']=values
    if kind=='triangle':
        sides=raw.get('sides')
        if not isinstance(sides,list) or len(sides)!=3:raise ValueError('animation_triangle')
        sides=[number(v,.000001,1e6) for v in sides]
        if any(str(float(v)) not in numbers for v in sides) or abs(sides[0]**2+sides[1]**2-sides[2]**2)>1e-6:raise ValueError('animation_triangle_values')
        result.update(sides=sides,mode='calculated')
    if kind=='balance':return None # Only the deterministic solver may supply balance values.
    sentence=raw.get('sentence')
    if kind=='grammar' and isinstance(sentence,dict):
        fields={key:text(sentence.get(key,''),70) for key in ['subject','verb','object']}
        if any(not value or value.casefold() not in given.casefold() for value in fields.values()):raise ValueError('animation_sentence')
        result['sentence']=fields
    return result

def attach_reality(workflow,raw,sources,question=''):
    evidence=' '.join(str(v.get('text','')) for v in sources.values())
    try:result=validate_reality(raw,evidence,question)
    except (ValueError,TypeError,AttributeError):result=None
    if not result:
        subject=workflow.get('subject','').casefold()
        primary=(question+' '+workflow.get('title','')).casefold()
        detail=' '.join(step['label']+' '+step['detail'] for step in workflow['steps']).casefold()
        kind=None
        for content in [primary,detail]:
            if subject=='physics':
                if re.search(r'weight|gravit|fall|وزن|کشش',content):kind='weight'
                elif re.search(r'newton|force|friction|accelerat|قوت|رگڑ|اسراع',content):kind='force'
                elif re.search(r'wave|harmonic|pendulum|oscillat|لہر|پینڈولم',content):kind='wave'
            elif subject=='biology':
                if re.search(r'photosynth|calvin|light reaction|ضیائی',content):kind='plant'
                elif re.search(r'neuron|nerve impulse|نرو|عصبی|اعصاب',content):kind='neuron'
            elif subject=='chemistry':
                if re.search(r'ethanol|alcohol|hydroxyl|الکوحل',content):kind='organic'
                elif re.search(r'covalent|electron sharing|shared electron|اشتراکی',content):kind='bond'
            elif subject=='computer':kind='network' if re.search(r'network|نیٹ ورک',content) else 'computer'
            elif subject=='english':kind='grammar' if re.search(r'subject.*verb|sentence|tense|grammar|فعل|جمل',content) else 'story'
            if kind:break
        if kind:result={'kind':kind,'mode':'illustrative'}
    if result:workflow['simulation']=result

REALITY_INSTRUCTIONS="""Also select top-level simulation for a supported real-world animation, so the learner sees objects rather than only diagram boxes. Schema: {"kind":"weight|force|plant|neuron|bond|organic|wave|grammar|story|triangle|computer|network","values":{"mass":2,"gravity":9.8},"sides":[4,3,5],"sentence":{"subject":"Ali","verb":"reads","object":"a book"}}. All numeric values must be actually given in the question or evidence. Supply only the fields relevant to that kind. No invented mass, force, height, friction or gravity values. For triangle, sides are base/upright/hypotenuse and must form a right triangle. Grammar words must come from the evidence or the user's example. Weight shows a falling apple and a mass/weight example, force shows a person pushing a trolley with friction, plant shows sunlight/gas/water flows, neuron shows a traveling impulse, bond is an explicitly illustrative H2 covalent-sharing example, organic illustrates ethanol's OH group, wave shows pendulum oscillation, grammar/story use a real reader and book, computer/network show physical computers and moving packets. Use bond only for covalent sharing, not ionic bonding. These animations are teaching illustrations, not live experiments or exact atomic trajectories. Omit simulation if the topic doesn't fit. The labeled concept map remains available alongside it."""
