from app.visual_orchestrator import orchestrate
from app.teaching_scenes import compile_teaching, verified_formula


def test_verified_short_answer_gets_visual_without_new_facts():
    text = 'Normal flora live at normal body sites. They compete with pathogens.'
    result = orchestrate(dict(answer=text, grounded=True, citations=[{'id':'p1'}]),
                         'What is normal flora?', 'Biology', 'English')
    assert ' '.join(s['explanation'] for s in result['workflow']['steps']) == text
    assert result['visual_plan']['stages'] == [{'mode':'whiteboard'}]


def test_existing_diagram_and_identifiers_survive():
    workflow = {'steps':[{'label':'Cell', 'formula':'x = 2'}], 'diagram':{'version':1}}
    answer = dict(answer='Cell', grounded=True, citations=[{'id':'p1'}], workflow=workflow)
    result = orchestrate(answer, 'Explain', 'Biology', 'Urdu')
    assert result['workflow'] is workflow
    assert result['visual_plan']['lesson_id'] == orchestrate(answer, 'Explain', 'Biology', 'Urdu')['visual_plan']['lesson_id']


def test_errors_are_not_turned_into_teaching_diagrams():
    answer = dict(answer='Unavailable', grounded=False, citations=[])
    assert orchestrate(answer, 'Explain', 'Biology', 'English') is answer


def test_notochord_reveals_only_supported_structures_on_their_spoken_beats():
    evidence = {'id': 'text', 'text': (
        'All chordates develop notochord during embryonic life. It is a rod-like semi rigid body. '
        'It extends throughout the length of body between gut and dorsal nerve cord.')}
    figure = {'id': 'figure', 'text': 'Notochord. Figure 1.17: Diagnostic characters of chordates',
              'source_url': '/book.pdf#page=22'}
    workflow = {'title': 'Notochord development', 'steps': [{
        'label': 'Position', 'detail': 'The notochord is rod-like. It lies between the gut and dorsal nerve cord. '
        'In vertebrates, it is replaced by the vertebral column.', 'source_id': 'text',
    }]}
    answer = {'answer': workflow['steps'][0]['detail'], 'grounded': True,
              'citations': [evidence], 'workflow': workflow}
    result = orchestrate(answer, workflow['title'], 'Biology', 'English', [evidence, figure])
    plan = result['workflow']['teaching']
    assert [beat.get('command', {}).get('focus') for beat in plan['beats'][0]] == [
        ['rod'], ['position'], None]
    assert plan['figure_source_id'] == figure['id']
    assert result['citations'] == [evidence, figure]


def test_contradiction_and_wrong_step_source_do_not_activate_scene():
    sources = [{'id':'p1', 'text':'Covalent bonds form when two atoms share electrons.'},
               {'id':'p2', 'text':'The periodic table groups chemical elements.'}]
    workflow = {'title':'Covalent bonds', 'steps':[
        {'detail':'These atoms do not share electrons.', 'source_id':'p1'},
        {'detail':'The atoms share electrons.', 'source_id':'p2'},
    ]}
    plan = compile_teaching(workflow, sources, 'Explain covalent bonds', 'Chemistry', 'English')
    assert all(not beat.get('command') for row in plan['beats'] for beat in row)


def test_formula_requires_the_same_complete_expression_in_source_and_narration():
    assert verified_formula('F = ma', 'Newton writes F=ma.', 'Use F = ma.')
    assert not verified_formula('F = ma', 'F = ma + 3.', 'Use F = ma.')
    assert not verified_formula('x = 10', 'The result is x = 100.', 'The result is x = 10.')
    assert not verified_formula('F = ma', 'Newton writes F=ma.', 'Force and mass are related.')
