"""Local lexical + Pinecone multilingual dense retrieval, RRF, then reranking."""
from concurrent.futures import ThreadPoolExecutor
import os
import time
from .pinecone_store import Store, Settings, PineconeUnavailable, read_state
from .retrieval_resilience import get_breaker


def fuse(rankings, limit=24, k=60):
    """RRF avoids comparing uncalibrated lexical scores to cosine similarities."""
    scores, documents = {}, {}
    for ranking in rankings:
        seen = set()
        for rank, hit in enumerate(ranking, 1):
            identity = hit['id']
            if identity in seen:
                continue
            seen.add(identity)
            documents.setdefault(identity, hit)
            scores[identity] = scores.get(identity, 0) + 1 / (k + rank)
    ordered = sorted(scores, key=lambda i: (-scores[i], i))[:limit]
    return [{**documents[i], 'score': scores[i]} for i in ordered]


def search(query, book_id, chapter, limit, lexical):
    started = time.monotonic()
    candidates = max(limit, min(40, int(os.getenv('TUTOR_RETRIEVAL_CANDIDATES', '20'))))
    diagnostics = {'mode': 'pinecone_hybrid', 'degraded': False, 'reranked': False}
    local = []
    breaker = None
    admitted = False
    try:
        settings = Settings.environment()
        state = read_state(settings)
        breaker = get_breaker(settings)
        admitted = breaker.admit()
        if not admitted:
            raise PineconeUnavailable('pinecone_circuit_open')
        store = Store(settings)
        # Lexical CPU work overlaps remote embedding + dense query latency.
        with ThreadPoolExecutor(max_workers=1) as executor:
            pending = executor.submit(lexical, query, book_id, chapter, candidates)
            try:
                dense = store.dense(query, book_id, chapter, candidates, state)
            finally:
                local = pending.result()
        combined = fuse([local, dense], candidates)
        diagnostics.update(lexical_candidates=len(local), dense_candidates=len(dense),
                           fused_candidates=len(combined), query_embedding_cached=store.embedding_cache_hit)
        try:
            hits = store.rerank(query, combined, limit)
            diagnostics['reranked'] = bool(combined)
            breaker.success()
        except PineconeUnavailable as exc:
            if os.getenv('TUTOR_RETRIEVAL_STRICT', '0') == '1':
                raise
            hits = combined[:limit]
            breaker.failure()
            admitted = False
            diagnostics.update(mode='pinecone_hybrid_unreranked', degraded=True, **exc.diagnostics())
        diagnostics['network_retries'] = store.network_retries
    except PineconeUnavailable as exc:
        if breaker is not None and admitted:
            breaker.failure()
        if os.getenv('TUTOR_RETRIEVAL_STRICT', '0') == '1':
            raise
        hits = (local or lexical(query, book_id, chapter, candidates))[:limit]
        diagnostics.update(mode='lexical_fallback', degraded=True, **exc.diagnostics())
    except Exception:
        # A failed local read must not leave a half-open cloud probe stuck.
        if breaker is not None and admitted:
            breaker.failure()
        raise
    diagnostics['latency_ms'] = round((time.monotonic() - started) * 1000, 2)
    return hits, diagnostics
