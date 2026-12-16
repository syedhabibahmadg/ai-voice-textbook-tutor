# Tutor Studio

**A voice tutor for Class 11 and 12 textbooks.** Ask a question about a chapter or an entire book. Listen to the explanation, watch the diagram take shape, then open the cited page to check the answer.

[![Tutor Studio walkthrough showing animated Biology and Physics lessons in a phone mockup](docs/media/walkthrough.gif)](docs/media/tutor-studio-40s.mp4)

**[Watch the 40-second demo](docs/media/tutor-studio-40s.mp4)** · [Download MP4](https://github.com/syedhabibahmadg/ai-voice-textbook-tutor/raw/refs/heads/main/docs/media/tutor-studio-40s.mp4) · [Architecture](#how-a-question-becomes-a-lesson) · [Run locally](#run-locally) · [Testing](#testing)

The walkthrough uses the Expo web app in a phone frame. Recorded questions went through the transcription and textbook services. The edit shortens loading and narration, including a condensed Physics explanation voiced by the app’s speech service.

## Explore a lesson

| Choose a book | Follow the drawing | Apply the idea |
| :---: | :---: | :---: |
| [![Class 11 bookshelf and voice tests](docs/media/bookshelf.jpg)](docs/media/bookshelf.jpg) | [![Photosynthesis lesson with sunlight, water and gas exchange](docs/media/biology.jpg)](docs/media/biology.jpg) | [![Newton’s second law illustrated with a loaded trolley](docs/media/physics.jpg)](docs/media/physics.jpg) |
| Pick a subject or try a sample question. | Trace how a plant uses light, water and carbon dioxide. | See how a 20 N net force accelerates a 5 kg trolley. |

- **Voice lessons** — Speak into the microphone or choose a recorded question under **Voice tests**. Select English, Urdu or Roman Urdu in Settings.
- **Textbook search** — Ask across a whole book or narrow the search to one chapter. Use **Text response** to read the answer and **Open source page** to check a citation.
- **Visual explanations** — Follow the pen, diagrams and animated examples as the tutor explains each step. The illustrations are teaching aids. Use the source PDF for the original figure.
- **Math lab** — Try `3(x+2)=18`. The solver expands the expression, isolates the variable and checks the result by substitution. Supported equations can also be plotted.

The manifest includes chapter mappings for **11 senior textbooks**. Class 11 covers Biology, Chemistry, Computer, English, Math and Physics. Class 12 covers the same subjects except Math. The app lists books indexed on your server. PDFs and the local database stay outside Git.

## How a question becomes a lesson

```mermaid
flowchart TD
    A["Expo app · Microphone or recorded question"] --> B["FastAPI · Audio checks and request queue"]
    B --> C["Groq Whisper · Speech to text"]
    C --> D{"Supported calculation?"}
    D -->|Yes| E["Local math solver · Working and checks"]
    D -->|No| F["Search the selected book or chapter"]
    G[("SQLite · Pages and passages")] --> F
    F -->|Default| H["Ranked textbook passages"]
    F -->|Optional| I["Pinecone · Dense search + lexical fusion + reranking"]
    I --> H
    H --> J["Groq · Explanation and source checks"]
    J --> K["Visual lesson planner"]
    E --> L["App · Steps, diagrams and graphs"]
    K --> L
    L --> M["Speech playback and step highlighting"]
    classDef client fill:#103b39,stroke:#34746d,color:#ffffff
    classDef data fill:#e2f4ff,stroke:#4b86ad,color:#113657
    classDef lesson fill:#e5f7cd,stroke:#6b9950,color:#163b26
    class A,B,L,M client
    class F,G,H,I data
    class E,J,K lesson
```

The default search runs against the local SQLite catalog. Optional Pinecone retrieval combines keyword matches with multilingual vector search before reranking. Calculated results are identified separately from textbook citations.

[Architecture and API details](docs/architecture.md) · [Pinecone setup](PINECONE_SETUP.md) · [Classroom testing](CLASSROOM_TESTING.md)

## Run locally

Use a Windows laptop with Python 3.11, Node.js 22, npm, FFmpeg and ffprobe on PATH. Run the following commands in PowerShell from the repository root. The Android build also needs JDK 17 and the Android SDK.

### 1. Configure the backend

```powershell
.\setup_server.bat
```

Setup creates a Python environment and copies [the configuration template](backend/.env.example) to `backend/.env` if needed. Set `GROQ_API_KEY` there for voice transcription and generated explanations. To select a specific available model, run `.\.venv\Scripts\python.exe -m backend.app.ai_models` and set `GROQ_MODEL`. Keep credentials on the server.

### 2. Index a textbook

Use a PDF you have permission to process. Match it to the edition in [the manifest](rag/manifest.json) and save it as `data/raw/<id>.pdf`. The following example lists the expected filenames for Class 11 Biology and Physics.

```powershell
New-Item -ItemType Directory -Force data/raw | Out-Null
$books = Get-Content rag/manifest.json -Raw | ConvertFrom-Json
$books | Where-Object { $_.grade -eq 11 -and $_.subject -in 'Biology','Physics' -and $_.chapter_starts } |
  Select-Object subject, title, @{Name='Filename'; Expression={ $_.id + '.pdf' }}
```

After placing the files, run the importer. For scanned pages, install the relevant Tesseract language data and set `$env:TUTOR_OCR_LANG='eng'` before importing.

```powershell
.\.venv\Scripts\python.exe -m rag.ingest --pdf-dir data/raw --grade 11 --subjects Biology Physics
.\start_server.bat
```

Keep the server window open. Check [health](http://127.0.0.1:8000/health), [indexed grades](http://127.0.0.1:8000/api/v1/grades) and [API docs](http://127.0.0.1:8000/docs) from the laptop. A healthy server can still have an empty library.

### 3. Open the client

In a second PowerShell window, run the web preview.

```powershell
cd mobile
npm ci --legacy-peer-deps
npx expo start --web --port 8081
```

Open `http://localhost:8081`. In **Settings**, enter `http://127.0.0.1:8000` on the laptop and choose **Test connection and save**. Open **Voice tests → Class 11 → Biology** to hear a sample question without granting microphone access.

For a standalone Android preview, run `.\.venv\Scripts\python.exe scripts/build_apk.py` from the repository root after installing the mobile dependencies. On the phone, use the **Phone server URL** printed by the launcher. Keep both devices on the same trusted Wi-Fi. This build accepts local HTTP addresses. The phone’s loopback address points to the phone itself.

> **Privacy and deployment**
>
> The laptop serves the API and local PDFs. Groq processes the recorded audio and the selected evidence for generated answers. Online speech services receive narration text. Enabling Pinecone also sends text for embedding and reranking. Use authorized materials and a trusted network. The classroom server does not provide public access control.

## Testing

```powershell
$env:PYTHONPATH = '.;backend'
.\.venv\Scripts\python.exe -m pytest tests -q
npm --prefix mobile run typecheck
node scripts/test_ui_navigation.cjs
node scripts/test_intro_board.cjs
node scripts/test_math_visuals.cjs
node scripts/test_math_speech.cjs
```

The automated checks use fixtures for network and native audio behavior. For a device check, run a recorded question, compare the answer to its source page, then repeat with the microphone. [Evaluation guide](evaluation/README.md) covers full-answer review.

## Code map

| Directory | What to look for |
| --- | --- |
| [mobile](mobile/) | React Native, Expo, TypeScript, SVG drawings, audio playback and math working |
| [backend/app](backend/app/) | FastAPI endpoints, provider clients, speech, lesson planning and the local math solver |
| [rag](rag/) | PDF extraction, optional OCR, chapter mapping, SQLite and Pinecone retrieval |
| [scripts](scripts/) | Server launchers, Android builds, evaluation and load tests |
| [tests](tests/) | Python regression tests for retrieval, answers, speech and classroom requests |

Developed by **Hafiz Syed Habib Ahmad Gillani**.
