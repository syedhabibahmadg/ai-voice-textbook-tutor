"""Compile narrated textbook claims into allowlisted, locally drawn scene cues."""

import json
from pathlib import Path
import re
import unicodedata


# Backend data must remain available independently of mobile app rollbacks.
RULES = json.loads(Path(__file__).with_name('teaching_rules.json').read_text(encoding='utf-8'))
RECIPES = RULES['recipes']
SCHEMATICS = RULES['labels']
TOPICS = RULES['topics']


def normalized(text):
    return ' '.join(unicodedata.normalize('NFKC', text).casefold().split())


NOTATION = str.maketrans({'−': '-', '×': '*', '÷': '/', '²': '^2', '³': '^3'})


def verified_formula(formula, evidence, spoken):
    if not isinstance(formula, str) or not re.fullmatch(r'[\w .()+*/=−×÷^→⇌–-]{3,120}', formula):
        return False
    if not any(symbol in formula for symbol in '=→⇌'):
        return False
    tokens = re.findall(r'[\w]+|[^\w\s]', formula.translate(NOTATION))
    pattern = r'(?<![\w^])' + r'\s*'.join(map(re.escape, tokens)) + r'(?![\w^]|\.\d|\s*[=+*/-])'
    # Match the complete notation, not a substring of a different equation.
    return all(re.search(pattern, text.translate(NOTATION)) for text in (evidence, spoken))


def notochord_figure(sources):
    return next((source for source in sources
                 if source.get('source_url') and 'notochord' in normalized(source.get('text', ''))
                 and re.search(r'figure\s+1[. ]17\s*:\s*diagnostic', normalized(source['text']))), None)


def compile_teaching(workflow, citations, question, subject, language):
    sources = {source['id']: source for source in citations}
    domain = {'math': 'mathematics', 'maths': 'mathematics', 'computer science': 'computer'}.get(
        subject.casefold(), subject.casefold())
    topic = normalized(question.split('\n', 1)[0] + ' ' + workflow['title'])
    recipes = [recipe for recipe in RECIPES.get(domain, ()) if re.search(TOPICS[recipe[0]], topic)]
    anatomy = domain == 'biology' and bool(re.search(TOPICS['notochord'], topic))
    beats = []

    for index, step in enumerate(workflow['steps']):
        content = step.get('explanation') or step.get('detail', '')
        chunks = [line.strip() for line in re.split(r'(?<=[.!?۔؟।])\s+|\n+', content) if line.strip()]
        source = sources.get(step.get('source_id'), {})
        evidence = source.get('text', '')
        passage = normalized(evidence)
        supported = [(scene, part, cue) for scene, part, predicate, cue in recipes
                     if re.search(predicate, passage)]
        row = []
        for chunk in chunks or [content]:
            spoken = normalized(chunk)
            command = None
            selected = []
            if not re.search(r'\b(?:not|never|incorrect|unlike)\b|نہیں|ਨਹੀਂ', spoken):
                selected = [(scene, part) for scene, part, cue in supported if re.search(cue, spoken)]
            if selected:
                kind = selected[-1][0]
                command = {'kind': kind, 'focus': [part for scene, part in selected if kind == scene],
                           'source_id': source['id']}
            elif verified_formula(step.get('formula'), evidence, chunk):
                command = {'kind': 'formula', 'text': step['formula'], 'source_id': source['id']}
            row.append({'text': chunk, **({'command': command} if command else {})})
        beats.append(row)

    diagram_source = notochord_figure(citations) if anatomy else None
    return {
        'version': 1,
        'beats': beats,
        'schematic_label': SCHEMATICS.get(language, 'schematic'),
        **({'figure_source_id': diagram_source['id']} if diagram_source else {}),
        **({'limited_anatomy': True} if anatomy else {}),
    }
