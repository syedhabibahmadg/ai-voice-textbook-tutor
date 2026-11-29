import copy
import json
from pathlib import Path
import pytest
from app.diagram_spec import validate_spec,attach_scene

EXAMPLES=json.loads((Path(__file__).parent/'fixtures/scene_examples.json').read_text(encoding='utf8'))
SOURCES={'s1':{'text':'Photosynthesis uses sunlight, water and carbon dioxide to form glucose and release oxygen. 2H2 + O2 forms 2H2O. Forces are 10 N left and 20 N right. The triangle sides are 3, 4 and 5. Ali reads a book.'}}
STEPS=[{'label':'Start','detail':'First idea.','explanation':'First idea.','source_id':'s1'},{'label':'Explain','detail':'Second idea.','explanation':'Second idea.','source_id':'s1'},{'label':'Result','detail':'Last idea.','explanation':'Last idea.','source_id':'s1'}]

@pytest.mark.parametrize('name',list(EXAMPLES))
def test_real_subject_scene_schema(name):
 result=validate_spec(EXAMPLES[name],STEPS,SOURCES)
 assert result['parts'] and result['arrows']
 assert result['quiz']['target'] in {p['id'] for p in result['parts']}
 if name=='math':assert result['parts'][0]['sides']==[4,3,5]

@pytest.mark.parametrize('bad',[
 {'id':'../unsafe'},{'x':float('nan')},{'x':101},{'w':1000},{'step':0},{'step':True},
 {'shape':'<svg>'},{'shape':'icon','icon':'https://bad/image.svg'},{'source_id':'invented'},
])
def test_invalid_part_rejected(bad):
 spec=copy.deepcopy(EXAMPLES['photosynthesis']);spec['parts'][0].update(bad)
 with pytest.raises((ValueError,TypeError)):validate_spec(spec,STEPS,SOURCES)

def test_missing_future_overlapping_or_duplicate_parts_are_rejected():
 for change in ['missing','future','duplicate','overlap']:
  spec=copy.deepcopy(EXAMPLES['photosynthesis'])
  if change=='missing':spec['arrows'][0]['from']='missing'
  if change=='future':spec['arrows'][0]['step']=0
  if change=='duplicate':spec['parts'][1]['id']=spec['parts'][0]['id']
  if change=='overlap':spec['parts'][1].update(x=4,y=4,w=24,h=21)
  with pytest.raises(ValueError):validate_spec(spec,STEPS,SOURCES)

def test_magnitudes_and_triangle_values_must_be_given_and_valid():
 spec=copy.deepcopy(EXAMPLES['physics']);spec['arrows'][0]['value']=123456
 with pytest.raises(ValueError):validate_spec(spec,STEPS,SOURCES)
 for sides in [[3,4,50],[3,4,100],[1,1,3],[float('inf'),4,5]]:
  spec=copy.deepcopy(EXAMPLES['math']);spec['parts'][0]['sides']=sides
  with pytest.raises(ValueError):validate_spec(spec,STEPS,SOURCES)

def test_cues_preserve_whole_explanation_and_can_reuse_an_earlier_part():
 flow={'kind':'flow','steps':copy.deepcopy(STEPS)}
 flow['steps'][0]['explanation']='Sunlight reaches the leaf.'
 flow['steps'][1]['explanation']='The leaf uses carbon dioxide. Water also enters.'
 attach_scene(flow,EXAMPLES['photosynthesis'],SOURCES)
 for step in flow['steps']:
  assert ' '.join(c['text'] for c in step['cues'])==step['explanation']
  assert all(set(c['targets'])<={p['id'] for p in flow['diagram']['parts']} for c in step['cues'])
 assert 'plant' in flow['steps'][1]['cues'][0]['targets']

def test_invalid_scene_keeps_lesson_with_bounded_shared_fallback():
 flow={'kind':'flow','steps':copy.deepcopy(STEPS)}
 attach_scene(flow,{'parts':'not a list'},SOURCES,'Urdu')
 assert len(flow['diagram']['parts'])==3
 assert all(p['label'] for p in flow['diagram']['parts'])
 assert flow['steps'][0]['cues']
