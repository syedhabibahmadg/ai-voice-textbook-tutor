"""Build a safe visual fallback from the verified answer, without adding facts."""
import hashlib
import re
from .teaching_scenes import compile_teaching, notochord_figure


def orchestrate(answer, question, subject, language, passages=()):
    if not answer.get('grounded') or not answer.get('citations'):
        return answer
    workflow = answer.get('workflow')
    if not workflow:
        text = answer['answer'].strip()
        paragraphs = [p.strip() for p in re.split(r'\n\s*\n|(?<=[.!?۔])\s+', text) if p.strip()]
        # Preserve the entire answer, including long final paragraphs.
        groups = paragraphs[:5] + ([' '.join(paragraphs[5:])] if len(paragraphs) > 5 else [])
        source = answer['citations'][0]['id']
        steps = []
        for index, paragraph in enumerate(groups or [text]):
            # Do not display an unfinished sentence as a concept heading.
            label = (f'اہم بات {index+1}' if language == 'Urdu' else f'Key idea {index+1}')
            steps.append(dict(label=label, detail=paragraph, explanation=paragraph,
                              source_id=source, shape='concept', visual='none'))
        workflow = dict(kind='outline', title=question[:140], subject=subject,
                        steps=steps, introduction='', conclusion='', complete_sections=True)
        answer = {**answer, 'workflow': workflow}
    identifier = hashlib.sha256((subject + language + answer['answer']).encode()).hexdigest()[:20]
    stages = []
    if workflow.get('introduction'):
        stages.append(dict(mode='introduction'))
    if workflow.get('simulation'):
        stages.append(dict(mode='simulation'))
    stages.append(dict(mode='labelled_diagram' if workflow.get('diagram') else 'whiteboard'))
    if any(step.get('formula') for step in workflow['steps']):
        stages.append(dict(mode='mathematical_representation'))
    if workflow.get('conclusion'):
        stages.append(dict(mode='summary'))
    if any(c.get('text') for c in answer['citations']):
        plan = compile_teaching(workflow, answer['citations'], question, subject, language)
        figure_id = plan.get('figure_source_id')
        citations = answer['citations']
        if plan.get('limited_anatomy') and not figure_id:
            figure = notochord_figure(passages)
            if figure:
                plan['figure_source_id'] = figure['id']
                citations = [*citations, figure]
        verified_steps = []
        for step, beats in zip(workflow['steps'], plan['beats']):
            formula = next((beat['command']['text'] for beat in beats
                            if beat.get('command', {}).get('kind') == 'formula'), None)
            verified_steps.append({**step, 'formula': formula})
        answer = {**answer, 'citations': citations,
                  'workflow': {**workflow, 'steps': verified_steps, 'teaching': plan}}
    return {**answer, 'visual_plan': dict(version=1, lesson_id=identifier, subject=subject,
            language=language, objective=question, stages=stages,
            source_ids=[c['id'] for c in answer['citations']])}
