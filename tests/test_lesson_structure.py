import json
import pytest
from app.providers import validate,require_response_language
from app.lesson_structure import split_lesson
from app.math_solver import solve

EVIDENCE=[dict(id='bio:1',subject='Biology',text='Light reactions absorb light. The Calvin cycle fixes carbon dioxide.')]

def body(answer,**extra):
 return dict(answer=answer,sources=[dict(id='bio:1',quote=EVIDENCE[0]['text'])],workflow=dict(title='Photosynthesis',kind='flow',steps=[dict(label='1. Light absorption',detail='Light reactions absorb light.',source_id='bio:1',answer_section=2),dict(label='2. Carbon fixation',detail='The Calvin cycle fixes carbon dioxide.',source_id='bio:1',answer_section=1)]),**extra)

@pytest.mark.parametrize('heading',['Conclusion','**Conclusion:**','### Summary','Recap:','Conclusion: '])
def test_intro_then_correct_sections_then_conclusion(heading):
 value=body('Photosynthesis uses light to make food.\n\n1. Light absorption\nLight reactions absorb light.\n\n2. Carbon fixation\nThe Calvin cycle fixes carbon dioxide.\n\n'+heading+'\nBoth stages help the plant make food.')
 result=validate(json.dumps(value),EVIDENCE,'English');flow=result['workflow']
 assert flow['introduction']=='Photosynthesis uses light to make food.'
 assert flow['conclusion']=='Both stages help the plant make food.'
 assert flow['steps'][0]['label']=='Light absorption'
 assert 'Calvin' not in flow['steps'][0]['explanation']
 assert 'fixes carbon dioxide' in flow['steps'][1]['explanation']
 assert 'Both stages' not in flow['steps'][1]['explanation']
 assert result['answer'].startswith(flow['introduction']) and result['answer'].endswith(flow['conclusion'])
 assert result['answer'].count('Both stages')==1
 assert flow['complete_sections']

def test_missing_paragraphs_use_supported_details_not_canned_facts():
 result=validate(json.dumps(body('1. Light absorption\nLight reactions absorb light.\n2. Carbon fixation\nThe Calvin cycle fixes carbon dioxide.')),EVIDENCE,'English')
 flow=result['workflow']
 assert flow['introduction'] and flow['conclusion']
 assert 'Light reactions absorb light.' in flow['introduction']
 assert 'The Calvin cycle fixes carbon dioxide.' in flow['conclusion']
 assert not result['answer'].lstrip().startswith('1.')

@pytest.mark.parametrize('language,intro,closing',[
 ('English','Here is an opening paragraph.','Here is the concluding paragraph.'),
 ('Urdu','آئیے پہلے پوری بات سمجھیں۔','آخر میں اہم بات یاد رکھیں۔'),
 ('Roman Urdu','Aaiye pehle poori baat samjhein.','Aakhir mein aham baat yaad rakhein.'),
])
def test_explicit_localized_paragraphs_survive_display_and_language_validation(language,intro,closing):
 value=body('1. Light absorption\nLight reactions absorb light.\n2. Carbon fixation\nThe Calvin cycle fixes carbon dioxide.',introduction=intro,conclusion=closing)
 if language=='Urdu':
  sections=[('روشنی کا جذب','روشنی والے عمل میں روشنی جذب ہوتی ہے۔'),
            ('Carbon fixation','Calvin cycle میں carbon dioxide استعمال ہوتی ہے۔')]
  value['workflow']['title']='Photosynthesis کا عمل'
  value['answer']='\n'.join(f'{i}. {label}\n{detail}' for i,(label,detail) in enumerate(sections,1))
  for step,(label,detail) in zip(value['workflow']['steps'],sections):
   step.update(label=label,detail=detail)
 result=require_response_language(validate(json.dumps(value),EVIDENCE,language),language)
 assert result['workflow']['introduction']==intro
 assert result['workflow']['conclusion']==closing
 assert result['answer'].startswith(intro) and result['answer'].endswith(closing)

def test_inline_conclusion_is_not_a_step():
 _,sections,closing=split_lesson('Opening.\n1. First.\n2. Second.\n\nConclusion: Final paragraph.')
 assert closing=='Final paragraph.' and 'Final' not in sections[2]

def test_unmatched_number_does_not_attach_unrelated_explanation():
 value=body('Intro.\n1. Carbon fixation\nThe Calvin cycle fixes carbon dioxide.\n2. Unrelated heading\nA different paragraph.')
 value['workflow']['steps'][0]['answer_section']=1
 flow=validate(json.dumps(value),EVIDENCE)['workflow']
 assert flow['steps'][0]['explanation']=='Light reactions absorb light.'

@pytest.mark.parametrize('language',['English','Urdu','Roman Urdu','Punjabi'])
def test_worked_math_also_has_opening_and_closing_paragraphs(language):
 result=solve('2x+3=11',language);flow=result['workflow']
 assert flow['introduction'] and flow['conclusion']
 assert result['answer'].startswith(flow['introduction']) and result['answer'].endswith(flow['conclusion'])


def test_explicit_recap_without_heading_is_not_read_inside_last_point():
 value=body('Opening paragraph.\n1. Light absorption\nLight reactions absorb light.\n2. Carbon fixation\nThe Calvin cycle fixes carbon dioxide.\n\nA final recap paragraph.',conclusion='A final recap paragraph.')
 result=validate(json.dumps(value),EVIDENCE)
 assert 'final recap' not in result['workflow']['steps'][-1]['explanation']
 assert result['answer'].count('A final recap paragraph.')==1

def test_heading_only_answer_point_keeps_full_teaching_detail():
 value=body('Opening.\n1. Light absorption\n2. Carbon fixation')
 result=validate(json.dumps(value),EVIDENCE)
 assert result['workflow']['steps'][0]['explanation']=='Light reactions absorb light.'
