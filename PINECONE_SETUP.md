# Pinecone hybrid textbook retrieval

This backend supports `legacy` retrieval and an opt-in `pinecone` pipeline:

1. Existing lexical ranking over the selected book/chapter in SQLite.
2. Pinecone multilingual-e5-large query embedding and filtered dense search.
3. Reciprocal rank fusion (RRF) of up to 20 lexical and 20 dense candidates.
4. Pinecone bge-reranker-v2-m3 selects the final five passages.
5. The existing Groq answer/visual teaching path uses those passages.

The keyword branch remains local. This is dense-plus-lexical hybrid retrieval,
not two Pinecone indexes or Pinecone Assistant. Groq remains the answer model.

## Configuration and sync

Keep `PINECONE_API_KEY` only in the ignored `backend/.env`. Other settings and
defaults are documented in `backend/.env.example`. There is no key in the APK.

Run these commands from the repository root after indexing your authorized textbooks. Comparison commands later in this guide refer to local evaluation files that are excluded from Git.

```powershell
.\.venv\Scripts\python.exe scripts\index_pinecone.py --sync --create
.\.venv\Scripts\python.exe scripts\index_pinecone.py --check
.\.venv\Scripts\python.exe scripts\index_pinecone.py --activate
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
```

`--create` only creates the configured index if absent, with 1024 dimensions,
cosine distance, AWS us-east-1 serverless, and deletion protection. An incompatible
existing index is rejected, never deleted or recreated. Charges and quotas follow
the Pinecone account's plan; the software does not upgrade the account.

Sync covers indexed class-11/12 books currently listed in the app catalog.
Manifest placeholders and obsolete duplicate records are excluded. Chunk text
is sent for embedding; Pinecone stores vectors and book/chapter/page/content-hash
metadata. Returned text is hydrated from the local SQLite source, preserving
page citations and rejecting wrong-book, wrong-chapter or stale remote records.

The sync is resumable. Content-keyed embeddings and acknowledged upload IDs live
under ignored `data/processed/`. A corpus/model snapshot uses its own namespace;
the active state is written only after all vectors are visible. After modifying
PDF extraction, rerun sync. Old namespaces are not automatically deleted.

Interactive requests have a shorter timeout than bulk sync. Embedding truncation
uses `END` for the model's token limit; full local chunk text still goes to the
reranker and answer model. No completed answers or expected benchmark answers
are cached or uploaded as training data.

After three consecutive cloud failures, a per-process circuit breaker uses local
search for 30 seconds. Only one request probes recovery after that interval.
This prevents repeated network waits during an outage. Diagnostics expose a safe
failure stage and exception class, never provider response bodies or credentials.

## Availability and diagnostics

`TUTOR_RETRIEVAL_PROVIDER=legacy` preserves the existing search route.
`TUTOR_RETRIEVAL_PROVIDER=pinecone` enables the new pipeline after activation.
The API includes a `retrieval` object with mode, latency, rerank/degradation state
and a safe reason code. Normal operation falls back to lexical search if Pinecone
is unavailable. A rerank-only failure is explicitly `pinecone_hybrid_unreranked`.
`TUTOR_RETRIEVAL_STRICT=1` disables both degradations for honest benchmarking.

To roll back, change `TUTOR_RETRIEVAL_PROVIDER` to `legacy` and restart the server.
Book ingestion, voice, existing UI and APK settings do not need a migration.

## Reproducible comparison

```powershell
.\.venv\Scripts\python.exe scripts\compare_retrieval.py --dataset evaluation\pinecone-final-dec11\questions.json --output evaluation\pinecone-final-dec11\paired-A.json --group A --model openai/gpt-oss-120b --delay 30 --allow-fallback
```

Repeat with B and C for the other fixed credential shards. Each book's two arms use
the same credential group. Multiple keys do not establish independent quotas.
This is fixed partitioning, not switching accounts after a
quota denial. Pacing is outside the measured request latency; in-request quota
waits remain included. If comparing arms in separate phases, identify that order
in the report rather than claiming a randomized paired trial.

Omit `--allow-fallback` for strict cloud-only diagnostics. With the flag, the
benchmark matches production availability behavior and records fallback modes
explicitly. Never describe fallback answers as full Pinecone/reranker successes.
The 10 December 20b run reached the observed 200,000-token/day model allowance;
that run is preserved separately and is not an unbiased database-accuracy result.
The controlled comparison pins Groq 120b for both retrieval arms; this is an
explicit generator change from the original application configuration.

Every reference quote and complete English/Urdu book coverage are checked before
execution. Dataset reuse is disclosed. Report whole-answer rubric grades and
reference-page recall separately: retrieval hits are not answer accuracy.
Failures stay in the attempt denominator. No automatic correctness is inferred
from HTTP 200, a grounded flag, citation presence or keyword matching.

The measured answer path excludes microphone, STT and speech playback. It does
not establish ten-phone voice latency or production capacity. Embedding cache
warmth, generator model, account assignment and test order must accompany results.

## API references

- https://docs.pinecone.io/reference/api/2025-10/inference/generate-embeddings
- https://docs.pinecone.io/reference/api/2025-10/inference/rerank
- https://docs.pinecone.io/guides/search/hybrid-search
