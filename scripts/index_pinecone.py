"""Sync the real indexed class-11/12 corpus; no benchmark answers are uploaded.

python scripts/index_pinecone.py --check
python scripts/index_pinecone.py --create --sync
python scripts/index_pinecone.py --activate  # only after a successful sync
"""
import argparse
from contextlib import closing
import json
from pathlib import Path
import sys
import time
from dataclasses import replace
from concurrent.futures import ThreadPoolExecutor, wait, FIRST_COMPLETED

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from dotenv import load_dotenv, set_key
load_dotenv(ROOT / 'backend/.env')
from rag.pinecone_store import (Store, Settings, PineconeUnavailable, corpus,
    corpus_digest, content_hash, checked_host, write_json, state_path, read_state)
from rag.ingest import connect, DATA


def sync(store, create=False, workers=2):
    desc = store.ensure_index(create=create)
    deadline = time.monotonic() + 120
    while not desc.get('status', {}).get('ready'):
        if time.monotonic() >= deadline:
            raise PineconeUnavailable('pinecone_index_initializing_retry_sync')
        time.sleep(2)
        desc = store.describe()
    host = checked_host(desc['host'])
    books = corpus()
    if not books:
        raise ValueError('No indexed class-11/12 books')
    digest = corpus_digest(books)
    namespace = store.settings.prefix + '-' + content_hash(digest + store.settings.model)[:20]
    if len(namespace) > 64:
        raise ValueError('PINECONE_NAMESPACE prefix must be at most 43 characters')
    ids = {b['id'] for b in books}
    with closing(connect()) as db:
        chunks = [dict(row) for row in db.execute('SELECT * FROM chunks ORDER BY id') if row['book_id'] in ids]
    progress_file = DATA / ('pinecone-sync-' + content_hash(store.settings.index + namespace)[:20] + '.json')
    try:
        completed = set(json.loads(progress_file.read_text(encoding='utf8'))['uploaded_ids'])
    except (OSError, ValueError, KeyError):
        completed = set()
    pending = [row for row in chunks if row['id'] not in completed]
    print(json.dumps({'books': len(books), 'chunks': len(chunks), 'remaining': len(pending), 'namespace': namespace}), flush=True)
    def upload(batch):
        for attempt in range(3):
            try:
                vectors = store.embeddings([row['text'] for row in batch], 'passage')
                records = [{'id': row['id'], 'values': vector, 'metadata': {
                    'book_id': row['book_id'], 'chapter': str(row['chapter']), 'page': row['page'],
                    'content_hash': content_hash(row['text'])}} for row, vector in zip(batch, vectors)]
                store.request('POST', '/vectors/upsert', {'namespace': namespace, 'vectors': records}, host=host)
                return [row['id'] for row in batch]
            except PineconeUnavailable as exc:
                if attempt == 2 or str(exc) not in ('pinecone_network_error', 'pinecone_http_500', 'pinecone_http_502', 'pinecone_http_503', 'pinecone_http_504'):
                    raise
                time.sleep(2 ** attempt)
    batches = iter(pending[start:start + 64] for start in range(0, len(pending), 64))
    # Bound in-flight work and only acknowledge successful, resumable batches.
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = set()
        for _ in range(workers):
            batch = next(batches, None)
            if batch:
                futures.add(pool.submit(upload, batch))
        while futures:
            done, futures = wait(futures, return_when=FIRST_COMPLETED)
            for future in done:
                completed.update(future.result())
                write_json(progress_file, {'uploaded_ids': sorted(completed)})
                print(f'Uploaded {len(completed)}/{len(chunks)}', flush=True)
                batch = next(batches, None)
                if batch:
                    futures.add(pool.submit(upload, batch))
    # Pinecone is eventually consistent: do not activate a half-visible snapshot.
    deadline = time.monotonic() + 60
    while True:
        stats = store.request('POST', '/describe_index_stats', {}, host=host)
        count = stats.get('namespaces', {}).get(namespace, {}).get('vectorCount', 0)
        if count >= len(chunks):
            break
        if time.monotonic() >= deadline:
            raise PineconeUnavailable('pinecone_visibility_wait_retry_sync')
        time.sleep(2)
    state = {'schema_version': 1, 'ready': True, 'index': store.settings.index,
        'host': host, 'namespace': namespace, 'embedding_model': store.settings.model,
        'dimension': store.settings.dimension, 'corpus_digest': digest,
        'books': books, 'chunks': len(chunks)}
    write_json(state_path(), state)
    return state


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--sync', action='store_true')
    parser.add_argument('--create', action='store_true', help='Create serverless AWS us-east-1 index if absent; never delete/recreate an existing index')
    parser.add_argument('--activate', action='store_true', help='Switch backend/.env only after a validated sync')
    parser.add_argument('--workers', type=int, choices=[1, 2, 3], default=2)
    args = parser.parse_args()
    if not any((args.check, args.sync, args.activate)) or args.create and not args.sync:
        parser.error('Use --check, --sync [--create], or --activate')
    settings = Settings.environment()
    if args.sync:
        # Bulk ingestion gets a longer bounded timeout than interactive queries.
        settings = replace(settings, timeout=30)
    store = Store(settings)
    if args.check:
        desc = store.ensure_index()
        store.embeddings(['A student learns from a textbook.'], 'query')
        store.rerank('textbook learning', [{'id': 'check', 'text': 'A student reads a textbook.', 'score': 1.0}], 1)
        print(json.dumps({'configured': True, 'index_ready': desc.get('status', {}).get('ready'), 'inference': 'passed'}))
    if args.sync:
        state = sync(store, create=args.create, workers=args.workers)
        print(json.dumps({'synced': True, 'books': len(state['books']), 'chunks': state['chunks']}))
    if args.activate:
        read_state(settings)
        set_key(str(ROOT / 'backend/.env'), 'TUTOR_RETRIEVAL_PROVIDER', 'pinecone')
        print('Activated Pinecone hybrid retrieval. Restart the backend.')


if __name__ == '__main__':
    try:
        main()
    except PineconeUnavailable as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(2)
