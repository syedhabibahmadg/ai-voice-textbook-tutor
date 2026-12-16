"""Merge final fixed-account runs and explicit rubric reviews, never guess labels."""
import argparse
from collections import Counter
from datetime import datetime, timezone, timedelta
import csv
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.compare_retrieval import metrics
from rag.pinecone_store import write_json


def summarize(directory, allow_incomplete=False):
    questions = json.loads((directory / 'questions.json').read_text(encoding='utf8'))
    labels = json.loads((directory / 'review-labels.json').read_text(encoding='utf8'))
    expected = {(q['id'], arm) for q in questions for arm in ('legacy', 'pinecone')}
    results, seen = [], set()
    generator_model = None
    expected_hash = hashlib.sha256((directory / 'questions.json').read_bytes()).hexdigest()
    paired = any((directory / f'paired-{g}.json').exists() for g in 'ABC')
    sources = [('paired', None)] if paired else [('baseline', 'legacy'), ('pinecone', 'pinecone')]
    for prefix, arm in sources:
        for group in 'ABC':
            path = directory / f'{prefix}-{group}.json'
            if not path.exists() and allow_incomplete:
                continue
            source = json.loads(path.read_text(encoding='utf8'))
            model = source['generation_model_requested']
            if generator_model is not None and generator_model != model:
                raise ValueError('Generator model differs between arms')
            generator_model = model
            if source['dataset_sha256'] != expected_hash:
                raise ValueError('Dataset hash mismatch: ' + path.name)
            for original in source['results']:
                row = dict(original)
                actual_arm = row['arm']
                key = (row['id'], row['arm'])
                if key in seen or key not in expected or (arm is not None and actual_arm != arm):
                    raise ValueError('Duplicate or unexpected case: ' + str(key))
                seen.add(key)
                if row.get('provider') == 'groq' and row.get('model') != generator_model:
                    raise ValueError('Generator model changed: ' + row['id'])
                if actual_arm == 'pinecone' and not source.get('allow_fallback', False) and row.get('http_status') == 200 and row.get('retrieval', {}).get('mode') != 'pinecone_hybrid':
                    raise ValueError('A degraded response must not count as full Pinecone success')
                review = labels['labels'].get(actual_arm + ':' + row['id'])
                if review:
                    row.update(review)
                elif not allow_incomplete:
                    raise ValueError('Missing explicit review: ' + actual_arm + ':' + row['id'])
                row['fixed_account_group'] = group
                results.append(row)
    if seen != expected and not allow_incomplete:
        raise ValueError(f'Run incomplete: {len(seen)}/{len(expected)}')
    state = json.loads((ROOT / 'data/processed/pinecone-state.json').read_text(encoding='utf8'))
    report_date = datetime.now(timezone(timedelta(hours=5))).date().isoformat()
    report = {'date': report_date, 'dataset_sha256': expected_hash,
        'books': len({q['textbook'] for q in questions}), 'questions_per_arm': len(questions),
        'distinct_reference_topics': len({(q['textbook'], q['evidence_page'], q['reference_answer']) for q in questions}),
        'class_11_books': len({q['textbook'] for q in questions if q['grade'] == 11}),
        'class_12_books': len({q['textbook'] for q in questions if q['grade'] == 12}), 'indexed_chunks': state['chunks'],
        'embedding_model': state['embedding_model'], 'reranker': 'bge-reranker-v2-m3',
        'generation_model': generator_model,
        'review_policy': labels['policy'], 'order': 'Counterbalanced AB/BA per question within each fixed account group.' if paired else 'Legacy first, then Pinecone within each fixed account group. Not randomized.',
        'scope': 'Source-verified reused questions. In-process chat-handler benchmark with real external inference RPCs; excludes ASGI admission, phone transfer, STT/TTS and physical phones. Separate live HTTP smoke checks verify deployment.',
        'timing_limitation': 'Both arms tested after ingestion, with the same pinned generator. Network/provider load and stochastic generation remain uncontrolled.' if paired else 'Baseline overlapped bulk Pinecone ingestion. Treat generation timings as observational; matched-retrieval.json separately counterbalances both search arms after ingestion.',
        'latency_scope': 'Pacing outside requests excluded; in-request quota waits and repairs included. All-attempt latency includes failures. HTTP-200 latency includes no-evidence replies.',
        'cache_scope': 'Content-keyed embeddings may be warm after transport probes; no completed-answer cache. Per-response cache state recorded.',
        'initial_probes': 'Earlier runs are preserved in separate evaluation folders and excluded from these final rates.',
        'retrieval_modes': {arm: dict(Counter(r.get('retrieval', {}).get('mode', 'retrieval_failed') for r in results if r['arm'] == arm)) for arm in ('legacy', 'pinecone')},
        'complete': seen == expected and all(r.get('judgment') in ('correct', 'incorrect', 'unanswered') for r in results),
        'metrics': metrics(results), 'results': sorted(results, key=lambda r: (r['id'], r['arm']))}
    matched_path = directory / 'matched-retrieval.json'
    if matched_path.exists():
        matched = json.loads(matched_path.read_text(encoding='utf8'))
        if matched['dataset_sha256'] != expected_hash or len(matched['results']) != len(expected):
            raise ValueError('Matched retrieval probe is incomplete or uses a different dataset')
        report['matched_retrieval_metrics'] = metrics(matched['results'])
    write_json(directory / 'comparison-final.json', report)
    with (directory / 'comparison-final.csv').open('w', newline='', encoding='utf-8-sig') as f:
        writer = csv.writer(f)
        writer.writerow(['Case', 'Class', 'Subject', 'Language', 'Setup', 'HTTP', 'Judgment', 'Total seconds', 'Retrieval seconds', 'Reference page hit', 'Review notes'])
        for r in report['results']:
            writer.writerow([r['id'], r['grade'], r['subject'], r['language'], r['arm'], r.get('http_status'), r.get('judgment'),
                             round(r['elapsed_ms'] / 1000, 3), round(r['retrieval_ms'] / 1000, 3) if r.get('retrieval_ms') is not None else 'Retrieval did not complete',
                             r.get('reference_page_hit'), r.get('review_notes', 'Not reviewed')])
    language_counts = dict(Counter(q['language'] for q in questions))
    lines = [f'Pinecone Hybrid Retrieval Comparison — {report_date}', '',
        f"{report['books']} books, {state['chunks']} chunks; {len(questions)} identical questions per setup ({language_counts.get('English',0)} English, {language_counts.get('Urdu',0)} Urdu).",
        f"Distinct reference topics: {report['distinct_reference_topics']}; translated question pairs are not independent knowledge items.",
        f"Pinned answer model: {generator_model}. Retrieval modes: {report['retrieval_modes']}",
        report['order'], report['scope'], report['latency_scope'], report['cache_scope'], report['timing_limitation'], '',
        'Accuracy is strict whole-answer source/rubric review, including material incorrect extra detail.',
        'Reviewed by Codex AI-assisted evaluation; not an independently human-adjudicated or unseen benchmark.', '']
    for arm in ('legacy', 'pinecone'):
        lines.append(arm.upper())
        for language in ('English', 'Urdu', 'all'):
            m = report['metrics'][arm].get(language)
            if not m:
                continue
            lines.append(f"{language}: {m['correct']}/{m['attempts']} fully correct ({m['whole_answer_accuracy_attempts_percent']}%); HTTP errors {m['errors']}; returned-answer accuracy {m['whole_answer_accuracy_returned_percent']}%.")
            lines.append(f"Reference-page recall@5: {m['reference_page_recall_at_5_percent']}%.")
            for label, key in [('All-attempt answer latency', 'all_attempt_latency'), ('HTTP-200 answer latency', 'end_to_end_answer'), ('Retrieval latency for HTTP-200 turns', 'retrieval')]:
                timing = m.get(key)
                if timing:
                    lines.append(f"{label}: mean {timing['mean_ms']/1000:.3f}s; median {timing['median_ms']/1000:.3f}s; p95 {timing['p95_ms']/1000:.3f}s.")
        lines.append('')
    if report.get('matched_retrieval_metrics'):
        lines.append('MATCHED SEARCH-ONLY PROBE AFTER INGESTION (no answer generation)')
        for arm in ('legacy', 'pinecone'):
            m = report['matched_retrieval_metrics'][arm]['all']
            t = m['all_attempt_latency']
            lines.append(f"{arm}: reference-page recall@5 {m['reference_page_recall_at_5_percent']}%; search mean {t['mean_ms']/1000:.3f}s; median {t['median_ms']/1000:.3f}s; p95 {t['p95_ms']/1000:.3f}s; HTTP errors {m['errors']}/{m['attempts']}.")
        lines.append('')
    previous = report['metrics']['legacy'].get('all', {})
    updated = report['metrics']['pinecone'].get('all', {})
    if report['complete'] and previous and updated:
        lines += ['INTERPRETATION',
            f"Correct attempts: {previous['correct']}/{previous['attempts']} -> {updated['correct']}/{updated['attempts']}. This small reused set is descriptive evidence, not proof of a general accuracy gain.",
            f"All-attempt mean: {previous['all_attempt_latency']['mean_ms']/1000:.2f}s -> {updated['all_attempt_latency']['mean_ms']/1000:.2f}s; median: {previous['all_attempt_latency']['median_ms']/1000:.2f}s -> {updated['all_attempt_latency']['median_ms']/1000:.2f}s. A lower mean must not be presented as a uniform speedup when median latency increases.",
            'Reference-page retrieval and whole-answer factual correctness are separate. Generation can still introduce errors after finding the correct source.', '']
    lines += ['Limitations: small reused reference set, one final run per arm, fixed account shards, nonrandomized case order and model variability. Do not extrapolate to all textbook questions or sustained user capacity.',
              f'Source: {directory / "comparison-final.json"} and per-group raw responses. Earlier probes are retained separately and excluded from these final rates.']
    (directory / 'comparison-final.txt').write_text('\n'.join(lines), encoding='utf8')
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--directory', type=Path, default=ROOT / 'evaluation/pinecone-comparison')
    parser.add_argument('--allow-incomplete', action='store_true')
    args = parser.parse_args()
    report = summarize(args.directory, args.allow_incomplete)
    print(json.dumps({'complete': report['complete'], 'metrics': report['metrics']}, indent=2))
