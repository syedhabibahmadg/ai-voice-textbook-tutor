import json
import httpx
import pytest
from rag import pinecone_store as ps
from rag import hybrid
from rag import ingest
from rag.retrieval_resilience import CircuitBreaker, _breaker


@pytest.fixture(autouse=True)
def isolated_breakers():
    _breaker.cache_clear()
    yield
    _breaker.cache_clear()


@pytest.fixture
def corpus(tmp_path, monkeypatch):
    monkeypatch.setattr(ingest, 'DATA', tmp_path)
    monkeypatch.setattr(ps, 'DATA', tmp_path)
    manifest = tmp_path / 'manifest.json'
    manifest.write_text(json.dumps([{'id': 'b', 'grade': 11}]))
    monkeypatch.setattr(ps, 'MANIFEST', manifest)
    with ingest.connect() as db:
        db.execute('INSERT INTO books VALUES(?,?,?)', ('b', json.dumps({'grade': 11, 'subject': 'Biology'}), 'v1'))
        for row in [('a', 'b', '1', 10, 'Plants absorb sunlight to produce food.'),
                    ('z', 'b', '2', 20, 'Cells use energy stored in molecules.'),
                    ('other', 'wrong-book', '1', 10, 'Do not cross books.')]:
            db.execute('INSERT INTO chunks VALUES(?,?,?,?,?)', row)
    return tmp_path


def test_fusion_uses_ranks_not_unrelated_score_scales():
    a = {'id': 'a', 'score': 100000}
    b = {'id': 'b', 'score': .1}
    result = hybrid.fuse([[a, b], [b]])
    assert [h['id'] for h in result] == ['b', 'a']
    assert hybrid.fuse([[a, a]])[0]['score'] == pytest.approx(1 / 61)


def test_pinecone_request_filters_and_hydrates_only_current_local_sources(corpus):
    def handler(request):
        data = json.loads(request.content)
        if request.url.path == '/embed':
            assert data['parameters']['input_type'] == 'query'
            return httpx.Response(200, json={'data': [{'values': [0.0] * 1024}]})
        assert data['filter'] == {'book_id': {'$eq': 'b'}, 'chapter': {'$eq': '1'}}
        return httpx.Response(200, json={'matches': [
            {'id': 'a', 'score': .9, 'metadata': {'content_hash': ps.content_hash('Plants absorb sunlight to produce food.')}},
            {'id': 'z', 'score': .8, 'metadata': {}},
            {'id': 'other', 'score': .7, 'metadata': {}},
            {'id': 'missing', 'metadata': {}}]})
    store = ps.Store(ps.Settings('test'), httpx.Client(transport=httpx.MockTransport(handler)))
    state = {'host': 'test.svc.pinecone.io', 'namespace': 'test'}
    hits = store.dense('sunlight', 'b', '1', 20, state)
    assert [h['id'] for h in hits] == ['a']
    assert hits[0]['page'] == 10 and hits[0]['chapter'] == '1'


def test_stale_remote_content_is_excluded(corpus):
    store = ps.Store(ps.Settings('test'), httpx.Client(transport=httpx.MockTransport(
        lambda r: httpx.Response(200, json={'matches': [{'id': 'a', 'metadata': {'content_hash': 'old'}}]}))))
    store.embeddings = lambda *args: [[0] * 1024]
    assert store.dense('q', 'b', None, 20, {'host': 'test.svc.pinecone.io', 'namespace': 'test'}) == []


def test_embedding_cache_does_not_mix_model_input_types(corpus):
    calls = []
    def handler(request):
        calls.append(json.loads(request.content)['parameters']['input_type'])
        return httpx.Response(200, json={'data': [{'values': [0.] * 1024}]})
    store = ps.Store(ps.Settings('test'), httpx.Client(transport=httpx.MockTransport(handler)))
    store.embeddings(['same text'], 'query')
    store.embeddings(['same text'], 'query')
    store.embeddings(['same text'], 'passage')
    assert calls == ['query', 'passage']


def test_rerank_uses_indices_and_retains_page_citations():
    store = ps.Store(ps.Settings('test'), httpx.Client(transport=httpx.MockTransport(
        lambda r: httpx.Response(200, json={'data': [{'index': 1, 'score': .95}]}))))
    hits = [{'id': 'a', 'text': 'a', 'page': 1, 'score': .01}, {'id': 'b', 'text': 'b', 'page': 2, 'score': .02}]
    result = store.rerank('q', hits, 1)
    assert result[0]['id'] == 'b' and result[0]['page'] == 2
    assert result[0]['fusion_score'] == .02


@pytest.mark.parametrize('index', [-1, 2, None])
def test_invalid_reranker_indices_are_rejected(index):
    store = ps.Store(ps.Settings('test'), httpx.Client(transport=httpx.MockTransport(
        lambda r: httpx.Response(200, json={'data': [{'index': index, 'score': .5}]}))))
    with pytest.raises(ps.PineconeUnavailable):
        store.rerank('q', [{'id': 'a', 'text': 'a', 'score': 1}], 1)


def test_missing_key_falls_back_but_strict_benchmark_fails(monkeypatch):
    monkeypatch.delenv('PINECONE_API_KEY', raising=False)
    monkeypatch.setenv('TUTOR_RETRIEVAL_STRICT', '0')
    lexical = lambda *args: [{'id': 'a', 'text': 'source'}]
    hits, info = hybrid.search('q', 'b', None, 5, lexical)
    assert hits and info['degraded'] and info['mode'] == 'lexical_fallback'
    assert info['reason'] == 'pinecone_key_missing'
    monkeypatch.setenv('TUTOR_RETRIEVAL_STRICT', '1')
    with pytest.raises(ps.PineconeUnavailable):
        hybrid.search('q', 'b', None, 5, lexical)


def test_state_invalidates_after_corpus_changes(corpus):
    settings = ps.Settings('test')
    ps.write_json(ps.state_path(), {'ready': True, 'index': settings.index, 'embedding_model': settings.model,
                                 'corpus_digest': ps.corpus_digest(ps.corpus())})
    assert ps.read_state(settings)['ready']
    with ingest.connect() as db:
        db.execute('UPDATE books SET fingerprint=? WHERE id=?', ('v2', 'b'))
    with pytest.raises(ps.PineconeUnavailable, match='stale'):
        ps.read_state(settings)


def test_rerank_failure_is_visible_and_not_counted_as_full_hybrid(monkeypatch):
    monkeypatch.setattr(hybrid.Settings, 'environment', lambda: ps.Settings('test'))
    monkeypatch.setattr(hybrid, 'read_state', lambda s: {})
    monkeypatch.setenv('TUTOR_RETRIEVAL_STRICT', '0')
    monkeypatch.setattr(ps.Store, 'dense', lambda *a: [{'id': 'a', 'text': 'a', 'score': .7}])
    def fail(*args):
        raise ps.PineconeUnavailable('pinecone_http_429')
    monkeypatch.setattr(ps.Store, 'rerank', fail)
    hits, info = hybrid.search('q', 'b', None, 5, lambda *a: [])
    assert hits and info['mode'] == 'pinecone_hybrid_unreranked'
    assert info['degraded'] and not info['reranked']


@pytest.mark.parametrize('host', ['https://example.com', 'https://evil.pinecone.io@evil.com', 'http://test.svc.pinecone.io', 'https://test.svc.pinecone.io/extra'])
def test_keys_never_sent_to_untrusted_index_hosts(host):
    with pytest.raises(ps.PineconeUnavailable):
        ps.checked_host(host)


def test_http_failure_does_not_expose_key_or_provider_body():
    store = ps.Store(ps.Settings('test-secret'), httpx.Client(transport=httpx.MockTransport(
        lambda r: httpx.Response(429, json={'message': 'sensitive test-secret'}))))
    with pytest.raises(ps.PineconeUnavailable) as exc:
        store.request('POST', '/embed', {})
    assert str(exc.value) == 'pinecone_http_429'


def test_retrieval_status_exposes_no_credentials(monkeypatch):
    from fastapi.testclient import TestClient
    from app.main import app
    monkeypatch.setenv('TUTOR_RETRIEVAL_PROVIDER', 'pinecone')
    monkeypatch.delenv('PINECONE_API_KEY', raising=False)
    response = TestClient(app).get('/api/v1/retrieval/status')
    assert response.status_code == 200
    assert response.json() == {'provider': 'pinecone', 'pinecone_configured': False,
                               'ready': False, 'reason': 'pinecone_key_missing'}


def test_existing_index_is_not_recreated_when_schema_differs():
    requests = []
    def handler(request):
        requests.append(request.method)
        return httpx.Response(200, json={'dimension': 768, 'metric': 'cosine'})
    store = ps.Store(ps.Settings('test'), httpx.Client(transport=httpx.MockTransport(handler)))
    with pytest.raises(ps.PineconeUnavailable, match='schema_mismatch'):
        store.ensure_index(create=True)
    assert requests == ['GET']


def test_missing_index_created_only_when_explicitly_requested():
    requests = []
    def handler(request):
        requests.append(request.method)
        if len(requests) == 1:
            return httpx.Response(404)
        if request.method == 'POST':
            body = json.loads(request.content)
            assert body['dimension'] == 1024 and body['deletion_protection'] == 'enabled'
            assert body['spec']['serverless'] == {'cloud': 'aws', 'region': 'us-east-1'}
            return httpx.Response(201, json={})
        return httpx.Response(200, json={'dimension': 1024, 'metric': 'cosine'})
    store = ps.Store(ps.Settings('test'), httpx.Client(transport=httpx.MockTransport(handler)))
    store.ensure_index(create=True)
    assert requests == ['GET', 'POST', 'GET']


def test_old_catalog_books_not_in_manifest_are_excluded(corpus):
    with ingest.connect() as db:
        db.execute('INSERT INTO books VALUES(?,?,?)', ('wrong-book', json.dumps({'grade': 12, 'subject': 'English'}), 'obsolete'))
    assert [b['id'] for b in ps.corpus()] == ['b']


def test_transient_network_retry_is_bounded_and_quota_is_not_retried(monkeypatch):
    monkeypatch.setattr(ps.time, 'sleep', lambda seconds: None)
    calls = []
    def handler(request):
        calls.append(1)
        if len(calls) == 1:
            raise httpx.ReadTimeout('temporary', request=request)
        return httpx.Response(200, json={'ok': True})
    store = ps.Store(ps.Settings('test'), httpx.Client(transport=httpx.MockTransport(handler)))
    assert store.request('POST', '/query', {})['ok']
    assert len(calls) == 2 and store.network_retries == 1
    calls.clear()
    def denied(request):
        calls.append(1)
        return httpx.Response(429, json={})
    store = ps.Store(ps.Settings('test'), httpx.Client(transport=httpx.MockTransport(denied)))
    with pytest.raises(ps.PineconeUnavailable, match='429'):
        store.request('POST', '/query', {})
    assert len(calls) == 1


def test_circuit_stops_repeated_network_waits_and_recovers_one_probe():
    now = [0]
    gate = CircuitBreaker(clock=lambda: now[0])
    for _ in range(3):
        assert gate.admit()
        gate.failure()
    assert not gate.admit()
    now[0] = 30
    assert gate.admit()
    assert not gate.admit()
    gate.success()
    assert gate.admit()


def test_open_circuit_uses_local_evidence_without_calling_pinecone(monkeypatch):
    monkeypatch.setattr(hybrid.Settings, 'environment', lambda: ps.Settings('test'))
    monkeypatch.setattr(hybrid, 'read_state', lambda s: {})
    monkeypatch.setenv('TUTOR_RETRIEVAL_STRICT', '0')
    calls = []
    def unavailable(*args):
        calls.append(1)
        raise ps.PineconeUnavailable('pinecone_network_error', stage='/query', error_type='ReadTimeout')
    monkeypatch.setattr(ps.Store, 'dense', unavailable)
    lexical = lambda *args: [{'id': 'local', 'text': 'Real local passage'}]
    for _ in range(3):
        hits, info = hybrid.search('q', 'b', None, 5, lexical)
        assert hits[0]['text'] == 'Real local passage'
        assert info['failure_stage'] == '/query'
    hits, info = hybrid.search('q', 'b', None, 5, lexical)
    assert len(calls) == 3 and hits
    assert info['reason'] == 'pinecone_circuit_open' and info['degraded']


def test_network_diagnostics_are_actionable_without_exposing_exception_text(monkeypatch):
    monkeypatch.setattr(ps.time, 'sleep', lambda seconds: None)
    def timeout(request):
        raise httpx.ReadTimeout('contains secret text', request=request)
    store = ps.Store(ps.Settings('secret-key'), httpx.Client(transport=httpx.MockTransport(timeout)))
    with pytest.raises(ps.PineconeUnavailable) as exc:
        store.request('POST', '/rerank', {})
    assert exc.value.diagnostics() == {'reason': 'pinecone_network_error',
                                      'failure_stage': '/rerank', 'failure_type': 'ReadTimeout'}
    assert 'secret' not in str(exc.value.diagnostics())
