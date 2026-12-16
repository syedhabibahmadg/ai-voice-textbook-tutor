# Tutor Studio architecture

[Walkthrough](media/tutor-studio-40s.mp4) · [Setup and overview](../README.md) · [Hybrid search](../PINECONE_SETUP.md)

## One voice turn

The app keeps the selected class, subject, book, chapter and response language with the question. A recorded sample and a microphone recording both go through the speech endpoint.

```mermaid
sequenceDiagram
    actor Learner
    participant App as Expo client
    participant API as FastAPI
    participant Voice as Speech services
    participant Books as Book index
    participant Model as Groq
    Learner->>App: Ask about a topic
    App->>API: Audio and language
    API->>Voice: Transcribe with Whisper
    Voice-->>API: Transcript
    API-->>App: Question text
    App->>API: Question, history and book scope
    alt Supported math calculation
        API->>API: Solve and build the working
    else Textbook question
        API->>Books: Search the book or chapter
        Books-->>API: Passages with PDF page numbers
        alt Evidence available
            API->>Model: Question and selected passages
            Model-->>API: Answer and supporting references
            API->>API: Check sources and plan visual steps
        else No evidence
            API-->>App: Explain that evidence is missing
        end
    end
    opt Lesson available
        API-->>App: Answer, steps and sources when applicable
        loop Narrated sections
            App->>API: Request speech for the section
            API->>Voice: Synthesize speech
            Voice-->>API: Audio
            API-->>App: Audio location
            App-->>Learner: Draw, highlight and play narration
        end
    end
```

## Data and decisions

| Boundary | Implementation | Behavior |
| --- | --- | --- |
| Book preparation | [Importer](../rag/ingest.py) · [Manifest](../rag/manifest.json) | PyMuPDF extracts pages, optionally runs OCR and stores chapter-tagged chunks in SQLite. The local catalog determines availability. |
| Search | [Catalog](../backend/app/catalog.py) · [Hybrid retrieval](../rag/hybrid.py) | The API checks the subject and grade against the book ID. Local lexical ranking is the default. Optional Pinecone combines dense and lexical hits using reciprocal rank fusion and a reranker. |
| Answer | [Routes](../backend/app/main.py) · [Providers](../backend/app/providers.py) | The server associates evidence with original PDF pages. Checking a source reference does not establish that every claim is correct. |
| Calculation | [Solver](../backend/app/math_solver.py) · [Math lesson](../mobile/MathLesson.tsx) | Supported calculations return working and a result. The app draws equations and available plots. |
| Explanation | [Planner](../backend/app/visual_orchestrator.py) · [Workflow](../mobile/Workflow.tsx) | Grounded answers can become visual lessons. The client renders the board and coordinates narration. |
| Speech | [Speech routes](../backend/app/speech.py) | Groq handles transcription. Synthesis supports Edge TTS, configured alternatives and fallback paths. Language and platform affect voice availability. |
| Concurrency | [Capacity](../backend/app/capacity.py) · [Shared requests](../backend/app/singleflight.py) | Per-process queues bound expensive work. Identical in-flight chat payloads can share one result. Provider quotas still apply. |

## Useful API calls

With the server running, open [interactive API docs](http://127.0.0.1:8000/docs). All paths below are relative to the server URL.

| Method | Path | Check |
| --- | --- | --- |
| GET | `/health` | Is the process responding? |
| GET | `/api/v1/grades` | Which grades have indexed material? |
| GET | `/api/v1/retrieval/status` | Which retrieval path is configured? |
| GET | `/api/v1/capacity` | What work is queued? |
| POST | `/api/v1/search` | Which passages match the question? |
| POST | `/api/v1/chat` | What answer, citations and visual steps were returned? |
| POST | `/api/v1/math/solve` | What working did the solver produce? |
| POST | `/api/v1/speech/transcribe` | What did the recognizer hear? |
| POST | `/api/v1/speech/synthesize` | Where can the client retrieve the audio? |

## Deployment boundaries

The default Android preview connects to a private HTTP address on the same network. The server can expose textbook pages and consume provider quota. Use a trusted network and keep the API private.

The optional [Dockerfile](../Dockerfile) expects a locally prepared `deployment/catalog.sqlite3`. Copy an authorized index from `data/processed` before a private image build. The resulting image contains textbook passages. Keep it private and supply original PDFs separately under `/app/data/raw` for local source links. Windows speech synthesis is unavailable inside the Linux container.
