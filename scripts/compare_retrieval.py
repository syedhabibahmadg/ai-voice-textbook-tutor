"""Paired, resumable legacy vs Pinecone evaluation; no synthetic accuracy labels.

Every source reference is checked before execution. Strict Pinecone mode forbids
quietly counting lexical fallback as hybrid success. Raw answers require review.
The optional --retrieval-only run measures reference-page recall, NOT accuracy.
"""
import argparse
from contextlib import closing
from datetime import datetime, timezone
import hashlib
import inspect
import json
import os
from pathlib import Path
import statistics
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / 'backend')]
from dotenv import load_dotenv
load_dotenv(ROOT / 'backend/.env')
from app import main as api
from app.providers import canonical_quote
from app.catalog import books
from rag.ingest import connect
from rag.pinecone_store import write_json
from fastapi import HTTPException


def verify(questions):
    catalog = {book['id']: book for book in books()}
    ids = set()
    with closing(connect()) as db:
        for q in questions:
            if q['id'] in ids:
                raise ValueError('Duplicate case ID: ' + q['id'])
            ids.add(q['id'])
            book = catalog.get(q['textbook'], {})
            if book.get('grade') != q['grade'] or book.get('subject') != q['subject']:
                raise ValueError('Book metadata mismatch: ' + q['id'])
            text = ' '.join(row['text'] for row in db.execute('SELECT text FROM chunks WHERE book_id=? AND page=? ORDER BY id', (q['textbook'], q['evidence_page'])))
            if canonical_quote(q['evidence_quote']) not in canonical_quote(text):
                raise ValueError('Reference quote not found: ' + q['id'])
    available = {b['id'] for b in books() if b['grade'] in (11, 12) and b.get('chunk_count', 0)}
    for language in ('English', 'Urdu'):
        if {q['textbook'] for q in questions if q['language'] == language} != available:
            raise ValueError('Dataset must cover every available class-11/12 book in ' + language)


def metrics(rows):
    report = {}
    for arm in ('legacy', 'pinecone'):
        report[arm] = {}
        for language in ('all', 'English', 'Urdu'):
            subset = [r for r in rows if r['arm'] == arm and (language == 'all' or r['language'] == language)]
            if not subset:
                continue
            returned = [r for r in subset if r.get('http_status') == 200]
            judged = [r for r in returned if r.get('judgment') in ('correct', 'incorrect', 'unanswered')]
            correct = sum(r.get('judgment') == 'correct' for r in judged)
            scored = [r for r in subset if 'reference_page_hit' in r]
            def timing(key, selected=None):
                values = [r[key] for r in (returned if selected is None else selected) if isinstance(r.get(key), (int, float))]
                if not values:
                    return None
                ordered = sorted(values)
                import math
                return {'mean_ms': round(statistics.mean(values), 2), 'median_ms': round(statistics.median(values), 2),
                        'p95_ms': round(ordered[math.ceil(.95 * len(ordered)) - 1], 2)}
            report[arm][language] = {'attempts': len(subset), 'returned': len(returned), 'errors': len(subset) - len(returned),
                'fully_reviewed_answers': len(judged), 'correct': correct,
                'whole_answer_accuracy_attempts_percent': round(100 * correct / len(subset), 2) if len(judged) == len(returned) and judged else None,
                'whole_answer_accuracy_returned_percent': round(100 * correct / len(returned), 2) if len(judged) == len(returned) and judged else None,
                'reference_page_recall_at_5_percent': round(100 * sum(r['reference_page_hit'] for r in scored) / len(subset), 2) if scored else None,
                'retrieval': timing('retrieval_ms'), 'end_to_end_answer': timing('elapsed_ms'),
                'all_attempt_latency': timing('elapsed_ms', subset),
                'correct_answer_latency': timing('elapsed_ms', [r for r in judged if r.get('judgment') == 'correct']),
                'failed_attempt_latency': timing('elapsed_ms', [r for r in subset if r.get('http_status') != 200])}
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dataset', default='evaluation/bilingual-page100-questions.json')
    parser.add_argument('--output', required=True)
    parser.add_argument('--arms', nargs='+', choices=['legacy', 'pinecone'], default=['legacy', 'pinecone'])
    parser.add_argument('--retrieval-only', action='store_true')
    parser.add_argument('--allow-fallback', action='store_true', help='Test actual production availability mode; explicitly report any degraded search')
    parser.add_argument('--delay', type=float, default=2.0)
    parser.add_argument('--model', help='Pin the SAME generator model for both arms; no rate-limit model switching')
    parser.add_argument('--group', choices=['A', 'B', 'C'], help='Fixed account shard; both arms of a book use the same account')
    parser.add_argument('--summarize', action='store_true')
    args = parser.parse_args()
    output = Path(args.output)
    if args.summarize:
        report = json.loads(output.read_text(encoding='utf8'))
        report['metrics'] = metrics(report['results'])
        write_json(output, report)
        print(json.dumps(report['metrics'], indent=2))
        return
    data = Path(args.dataset).read_bytes()
    questions = json.loads(data)
    verify(questions)
    if args.group:
        os.environ['TUTOR_PILOT_GROUP'] = args.group
        selected = 'ABC'.index(args.group)
        book_ids = list(dict.fromkeys(q['textbook'] for q in questions))
        questions = [q for q in questions if book_ids.index(q['textbook']) % 3 == selected]
    # Wait within this fixed account, without model/key hopping on quota denial.
    os.environ['CLASSROOM_GROQ_WAIT_SECONDS'] = '60'
    if args.model:
        os.environ['GROQ_MODEL'] = args.model
        os.environ['GROQ_RATE_LIMIT_FALLBACK_MODELS'] = ''
    # Exact previous lexical pipeline, including its existing Urdu term rewrite.
    os.environ.pop('TUTOR_EMBED_MODEL', None)
    report = {'timestamp_utc': datetime.now(timezone.utc).isoformat(),
        'dataset_sha256': hashlib.sha256(data).hexdigest(), 'dataset': args.dataset,
        'scope': 'Retrieval only; reference-page recall is NOT answer accuracy' if args.retrieval_only else 'Textbook app answer path; excludes microphone, STT and TTS',
        'generation_model_requested': args.model or 'existing configuration',
        'fixed_account_group': args.group or 'A',
        'allow_fallback': args.allow_fallback,
        'order': 'Counterbalanced AB/BA per question when both arms requested',
        'cache': 'Local lexical cache and content-keyed query embeddings may warm; no completed-answer cache',
        'source_quotes_verified': len(questions), 'results': []}
    if output.exists():
        existing = json.loads(output.read_text(encoding='utf8'))
        for key in ('dataset_sha256', 'scope', 'generation_model_requested'):
            if report[key] != existing[key]:
                raise ValueError('Resume configuration mismatch: ' + key)
        if bool(existing.get('allow_fallback', False)) != args.allow_fallback:
            raise ValueError('Resume availability-mode mismatch')
        report = existing
    done = {(r['id'], r['arm']) for r in report['results']}
    original_retrieve = api.retrieve
    try:
        for i, question in enumerate(questions):
            arms = args.arms if i % 2 == 0 else list(reversed(args.arms))
            for arm in arms:
                if (question['id'], arm) in done:
                    continue
                os.environ['TUTOR_RETRIEVAL_PROVIDER'] = arm
                os.environ['TUTOR_RETRIEVAL_STRICT'] = '0' if args.allow_fallback else '1'
                payload = {k: question[k] for k in ('grade', 'subject', 'textbook', 'language')}
                payload.update(query=question['question'], chapter=question.get('chapter'))
                captured = {}
                def capture(q):
                    result = original_retrieve(q)
                    captured.update(result)
                    return result
                api.retrieve = capture
                start = time.monotonic()
                row = {**question, 'arm': arm, 'judgment': None, 'reviewer': '', 'review_notes': ''}
                try:
                    q = api.Question(**payload)
                    result = api.retrieve(q) if args.retrieval_only else api.chat(q)
                    row.update(http_status=200, answer=result.get('answer'), citations=result.get('citations'),
                               provider=result.get('provider'), model=result.get('model'), grounded=result.get('grounded'))
                except HTTPException as exc:
                    row.update(http_status=exc.status_code, error=exc.detail)
                except Exception as exc:
                    row.update(http_status=0, error_type=type(exc).__name__)
                info = captured.get('retrieval', {})
                row.update(elapsed_ms=round((time.monotonic() - start) * 1000, 2),
                    retrieval_ms=info.get('total_latency_ms'), retrieval=info,
                    reference_page_hit=any(h.get('page') == question['evidence_page'] for h in captured.get('passages', [])),
                    retrieved_passages=captured.get('passages', []))
                report['results'].append(row)
                report['metrics'] = metrics(report['results'])
                write_json(output, report)
                print(arm, question['id'], row['http_status'], row['elapsed_ms'], 'reference_hit', row['reference_page_hit'], flush=True)
                if args.delay > 0:
                    time.sleep(args.delay)
    finally:
        api.retrieve = original_retrieve
    print(json.dumps(report['metrics'], indent=2))


if __name__ == '__main__':
    main()
