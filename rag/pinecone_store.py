"""Pinecone REST adapter. No credentials or textbook answers are persisted here.

Uses the documented 2025-10 Vectors and Inference APIs. Embeddings are cached
by model/content, never by a benchmark question's expected answer.
"""
from dataclasses import dataclass, field
from functools import lru_cache
from contextlib import closing
from pathlib import Path
from urllib.parse import urlparse
import hashlib
import json
import math
import os
import sqlite3
import time

import httpx
from .ingest import DATA, MANIFEST, connect


API = 'https://api.pinecone.io'
API_VERSION = '2025-10'


class PineconeUnavailable(RuntimeError):
    """Safe, bounded reason code suitable for diagnostics; never raw HTTP bodies."""
    def __init__(self, reason, stage=None, error_type=None):
        super().__init__(reason)
        self.stage = stage
        self.error_type = error_type

    def diagnostics(self):
        return {k: v for k, v in {'reason': str(self), 'failure_stage': self.stage,
                                  'failure_type': self.error_type}.items() if v is not None}


@dataclass(frozen=True)
class Settings:
    key: str = field(repr=False)
    index: str = 'tutor-textbooks-v1'
    model: str = 'multilingual-e5-large'
    dimension: int = 1024
    reranker: str = 'bge-reranker-v2-m3'
    timeout: float = 6.0
    prefix: str = 'textbooks'

    @classmethod
    def environment(cls):
        key = os.getenv('PINECONE_API_KEY', '').strip()
        if not key:
            raise PineconeUnavailable('pinecone_key_missing')
        model = os.getenv('PINECONE_EMBED_MODEL', 'multilingual-e5-large').strip()
        # Changing the model requires a separate index + complete reindex.
        if model != 'multilingual-e5-large':
            raise PineconeUnavailable('unsupported_embedding_model')
        return cls(key=key, index=os.getenv('PINECONE_INDEX', 'tutor-textbooks-v1'),
                   model=model, reranker=os.getenv('PINECONE_RERANK_MODEL', 'bge-reranker-v2-m3'),
                   timeout=min(30.0, max(1.0, float(os.getenv('PINECONE_TIMEOUT_SECONDS', '6')))),
                   prefix=os.getenv('PINECONE_NAMESPACE', 'textbooks'))


def content_hash(text):
    return hashlib.sha256(text.encode('utf8')).hexdigest()


def corpus():
    """Only books actually indexed for classes 11/12, not manifest placeholders."""
    allowed = {b['id'] for b in json.loads(MANIFEST.read_text(encoding='utf8')) if b.get('grade') in (11, 12)}
    with closing(connect()) as db:
        books = []
        for row in db.execute('SELECT id, metadata, fingerprint FROM books ORDER BY id'):
            meta = json.loads(row['metadata'])
            if row['id'] in allowed and meta.get('grade') in (11, 12) and db.execute('SELECT 1 FROM chunks WHERE book_id=? LIMIT 1', (row['id'],)).fetchone():
                books.append({'id': row['id'], 'fingerprint': row['fingerprint'],
                              'grade': meta['grade'], 'subject': meta['subject']})
    return books


def corpus_digest(books):
    return content_hash(json.dumps(books, sort_keys=True, ensure_ascii=False))


def state_path():
    return DATA / 'pinecone-state.json'


def write_json(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + '.tmp')
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf8')
    temp.replace(path)


def read_state(settings):
    try:
        state = json.loads(state_path().read_text(encoding='utf8'))
    except (OSError, ValueError):
        raise PineconeUnavailable('pinecone_index_not_synced') from None
    if (not state.get('ready') or state.get('index') != settings.index
            or state.get('embedding_model') != settings.model
            or state.get('corpus_digest') != corpus_digest(corpus())):
        raise PineconeUnavailable('pinecone_index_stale')
    return state


def checked_host(host):
    host = host if host.startswith('https://') else 'https://' + host
    parsed = urlparse(host)
    if (parsed.scheme != 'https' or not parsed.hostname or
            not parsed.hostname.endswith('.pinecone.io') or parsed.username or
            parsed.password or parsed.port not in (None, 443) or parsed.path not in ('', '/') or parsed.query or parsed.fragment):
        raise PineconeUnavailable('invalid_pinecone_host')
    return host.rstrip('/')


@lru_cache(maxsize=4)
def http_client(settings):
    # Share connection pools across student requests. No per-request TLS setup.
    return httpx.Client(timeout=httpx.Timeout(settings.timeout, connect=min(3, settings.timeout)),
                        headers={'Api-Key': settings.key, 'X-Pinecone-Api-Version': API_VERSION},
                        follow_redirects=False)


class Store:
    def __init__(self, settings, client=None):
        self.settings = settings
        self.client = client or http_client(settings)
        self.network_retries = 0
        self.embedding_cache_hit = None

    def request(self, method, path, body=None, host=API):
        # One bounded retry for transient read/inference transport failures.
        # No retry on quota denial or auth errors; never switch projects/keys.
        retryable = method == 'GET' or path in ('/embed', '/rerank', '/query')
        for attempt in range(2 if retryable else 1):
            try:
                response = self.client.request(method, host + path, json=body)
                if response.status_code in (500, 502, 503, 504) and retryable and attempt == 0:
                    self.network_retries += 1
                    time.sleep(.15)
                    continue
                break
            except httpx.HTTPError as exc:
                if not retryable or attempt:
                    raise PineconeUnavailable('pinecone_network_error', stage=path,
                                              error_type=type(exc).__name__) from None
                self.network_retries += 1
                time.sleep(.15)
        if response.status_code >= 300:
            # No raw response text: providers can include request/credential data.
            raise PineconeUnavailable(f'pinecone_http_{response.status_code}', stage=path,
                                      error_type='HTTPStatusError')
        try:
            return response.json()
        except ValueError:
            raise PineconeUnavailable('pinecone_invalid_json') from None

    def describe(self):
        from urllib.parse import quote
        return self.request('GET', '/indexes/' + quote(self.settings.index, safe=''))

    def ensure_index(self, create=False):
        try:
            desc = self.describe()
        except PineconeUnavailable as exc:
            if not create or str(exc) != 'pinecone_http_404':
                raise
            self.request('POST', '/indexes', {'name': self.settings.index, 'dimension': self.settings.dimension,
                         'metric': 'cosine', 'vector_type': 'dense',
                         'spec': {'serverless': {'cloud': 'aws', 'region': 'us-east-1'}},
                         'deletion_protection': 'enabled'})
            desc = self.describe()
        if desc.get('dimension') != self.settings.dimension or desc.get('metric') != 'cosine':
            raise PineconeUnavailable('pinecone_index_schema_mismatch')
        return desc

    def embeddings(self, texts, input_type):
        if input_type not in ('query', 'passage'):
            raise ValueError('Invalid embedding input type')
        DATA.mkdir(parents=True, exist_ok=True)
        keys = [content_hash(self.settings.model + ':' + input_type + ':' + t) for t in texts]
        result = [None] * len(texts)
        missing = []
        with closing(sqlite3.connect(DATA / 'pinecone-embeddings.sqlite3', timeout=15)) as db:
            db.execute('CREATE TABLE IF NOT EXISTS embeddings (id TEXT PRIMARY KEY, value TEXT NOT NULL)')
            for i, key in enumerate(keys):
                row = db.execute('SELECT value FROM embeddings WHERE id=?', (key,)).fetchone()
                if row:
                    result[i] = json.loads(row[0])
                else:
                    missing.append(i)
            if missing:
                response = self.request('POST', '/embed', {'model': self.settings.model,
                    'parameters': {'input_type': input_type, 'truncate': 'END'},
                    'inputs': [{'text': texts[i]} for i in missing]})
                data = response.get('data', [])
                if len(data) != len(missing):
                    raise PineconeUnavailable('pinecone_embedding_count_mismatch')
                for i, item in zip(missing, data):
                    values = item.get('values', [])
                    if len(values) != self.settings.dimension or any(not math.isfinite(v) for v in values):
                        raise PineconeUnavailable('pinecone_embedding_dimension_mismatch')
                    result[i] = values
                    db.execute('INSERT OR REPLACE INTO embeddings VALUES (?,?)', (keys[i], json.dumps(values)))
                db.commit()
        self.embedding_cache_hit = not missing
        return result

    def dense(self, query, book_id, chapter, limit, state):
        filters = {'book_id': {'$eq': book_id}}
        if chapter is not None:
            filters['chapter'] = {'$eq': str(chapter)}
        response = self.request('POST', '/query', {'namespace': state['namespace'],
            'vector': self.embeddings([query], 'query')[0], 'topK': limit,
            'filter': filters, 'includeMetadata': True, 'includeValues': False},
            host=checked_host(state['host']))
        matches = response.get('matches', [])
        # Hydrate from SQLite, never teach from unchecked remotely returned text.
        hits = []
        with closing(connect()) as db:
            for match in matches:
                row = db.execute('SELECT * FROM chunks WHERE id=? AND book_id=?', (match.get('id'), book_id)).fetchone()
                if not row or (chapter is not None and row['chapter'] != str(chapter)):
                    continue
                if match.get('metadata', {}).get('content_hash') != content_hash(row['text']):
                    continue
                hits.append({**dict(row), 'score': match.get('score', 0)})
        return hits

    def rerank(self, query, hits, limit):
        if not hits:
            return []
        response = self.request('POST', '/rerank', {'model': self.settings.reranker, 'query': query,
            'documents': [{'id': h['id'], 'text': h['text']} for h in hits],
            'top_n': min(limit, len(hits)), 'return_documents': False,
            'parameters': {'truncate': 'NONE'}})
        ranked, seen = [], set()
        for item in response.get('data', []):
            i = item.get('index')
            if not isinstance(i, int) or i < 0 or i >= len(hits) or i in seen:
                raise PineconeUnavailable('pinecone_invalid_rerank_index')
            score = item.get('score')
            if not isinstance(score, (int, float)) or not math.isfinite(score):
                raise PineconeUnavailable('pinecone_invalid_rerank_score')
            seen.add(i)
            ranked.append({**hits[i], 'fusion_score': hits[i]['score'], 'score': score})
        if len(ranked) != min(limit, len(hits)):
            raise PineconeUnavailable('pinecone_incomplete_rerank')
        return ranked
