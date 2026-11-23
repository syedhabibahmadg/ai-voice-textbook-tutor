# Verified checkpoint — 18 November 2026

- Signed standalone Android APK built locally: `AI-Voice-Textbook-Tutor-v0.1.0.apk`; contains the Hermes app bundle and passes APK v2 signature verification. Server key is excluded. Android 13 emulator install and navigation passed.
- Voice conversation: tap once, speak, pause about 1 second, receive a spoken reply, then listen again. End button, navigation and backgrounding stop capture. Language controls are in Settings and persist on the device. Text response button reveals question/answer history.
- Interruption: Android voice-communication capture requests hardware echo cancellation where available; sustained nearby speech stops TTS and preserves the new question. Server trims prior playback audio before Whisper. Four voice-activity tests pass; physical-phone speaker echo and threshold tuning remain unverified. Interrupt reply button provides a manual path.
- Class 11 English-medium sources: Computer 144 pages/343 chunks, English 168/412, Math 312/603, Chemistry 344/828. Total 968 pages/2,186 chunks. Computer and scanned pages use full-page English OCR at 180 DPI, up to four workers. All four answer real whole-book questions with Groq and verified original PDF citations. Drive Class 11 folder was listed again and contains these four English-medium books plus Urdu/Islamiat; no Class 11 Physics/Biology PDFs were present there.
- Whole-book retrieval: chapter=null searches all chapters of the selected book. Conversational stop words, simple inflections, Urdu terms and optional Groq query translation reduce false misses. Definition headings are prioritized. Cached book indexes invalidate on fingerprint changes. Grade/book isolation remains enforced.
- Real Groq whole-book checks: Computer English and Roman Urdu (PDF46), Chemistry (PDF12), English (PDF5), Math (PDF4), all generated and grounded. Five warm server request samples took 672–1,047 ms; these exclude recording, silence detection and device TTS. Cold requests and network conditions vary.
- Whisper large-v3-turbo recognized the English question after the server trimmed a 2-second prefix; complete transcription request 1,047 ms. Mono 16kHz/32kbps capture reduces uploads. Groq SDK client connections are reused; generated answers are kept brief. Urdu audio accuracy is not yet evaluated.
- Citation source IDs and quotes are checked. Unicode hyphens, quotation marks and ligatures are normalized so typography alone does not reject valid evidence; changed factual words still fail validation. Real Groq response inspections confirmed this fix.
- Backend: 13 tests pass; voice activity: 4 pass; TypeScript passes. Test artifacts remain in the local outputs directory. Physical phone full-duplex voice interruption is not claimed tested.
- Windows start_server.bat serves 0.0.0.0:8000 and prints the current LAN URL. backend/.env is ignored and contains the local key only. No firewall disabling or internet exposure was introduced.
- Other classes and Class 11 Urdu/Farsi/Islamiat are deferred under the user's narrowed scope. Qwen3-4B weights were not downloaded; Ollama fallback remains optional.

Remaining: physical-device echo/interruption evaluation, Urdu speech evaluation, later non-English books/other classes, quizzes/progress and production hardening.


## 23 November: supplied local PDFs and Urdu voice
- Computer/English PDFs in Downloads match indexed sources byte-for-byte. Added supplied Physics and Biology PDFs with local source IDs and PDF citation routes; both indexed with English OCR. Real Groq answers passed for Physics physical quantities (PDF5) and Biology homeostasis (PDF51).
- Added Edge TTS Urdu playback with exact ur-PK-AsadNeural voice. Real Urdu audio sample generated (70,416 bytes). Urdu questions use the Urdu STT hint; the tutoring prompt requests easy Urdu script suitable for a child. Other response languages retain device speech.
- Audio rendering has bounded concurrency, timeout and a bounded ten-minute memory cache. Urdu audio uses the server URL rather than requiring an installed device Urdu voice.
- Supplied exact quote hints reduce OCR-induced citation validation failures without accepting invented source IDs or altered quote words.
- APK version 0.1.1 / Android version code 2. Physical-phone Edge playback and speaker interruption still require device evaluation.


## Reviewed Class 11 chapter organization — 23 November
- Reviewed actual contents and chapter-opening pages in cached PDF/OCR text for all six indexed books. Biology 12 chapters; Computer 9; English 14; Physics 12; Mathematics 14; Chemistry 16.
- Explicit boundaries are now authoritative. A later mention of another chapter cannot overwrite the assigned chapter. Front matter is omitted from chapter cards; Math answers (PDF294–312) and Physics bibliography (PDF276) remain separate from the final chapter. Whole-book retrieval still spans the selected book.
- Chapter API returns sequential IDs, exact PDF ranges and available chapter titles. Existing APKs use these server-supplied ranges without requiring an update. Re-enter the book to refresh its list.
- Running-server chapter-list checks passed for all six books. All 77 chapters passed first/last content retrieval and strict book/chapter/page-range isolation checks. Regression suite: 15 tests passed.
- Bilingual testing found and fixed Urdu query transliteration gaps and harmless capitalization mismatches in source quotes. Changed factual words and invented source IDs remain rejected. Live Groq testing is paced to respect provider rate limits; final bilingual results are recorded locally in outputs/Chapter-mapping-tests.json.

- Final live bilingual matrix completed: 24 real Groq responses passed, covering English and Urdu in chapter and whole-book mode across all six books. Rate-limited requests were retried with pacing; no fallback was counted as a generated-answer pass.


## Chapter selection compatibility correction
- Fixed a response-contract regression: the shipped APK distinguishes books from chapters using the presence of `title`. Reviewed chapter responses now use `chapter_title`, restoring enabled chapter cards in existing installs. Future mobile code detects chapter page fields first and restricts indexing-based disabling to textbook lists.
- Added an API regression test covering the reviewed chapter payload and a chapter-filtered cited answer. Backend: 16 tests passed; mobile TypeScript passed.
- Running-server checks: Chemistry Chapter 1 returned generated evidence on PDF12; Biology Chapter 1 returned generated evidence on PDF4/8. Both responses use the same chapter ID selected from the live catalog and preserve chapter-range isolation. No connected emulator/phone was available for physical tap testing.
- Existing app users should leave/re-enter the book or restart the app to discard the stale disabled chapter list; no APK replacement is required for the server compatibility fix.


## Class 12 supplied textbooks — 23 November
- Imported all five supplied Downloads PDFs by content hash, replacing the old Class 12 catalog entries for those subjects. Original files were preserved. New sources use local PDF citation URLs rather than invented Drive references.
- Chemistry 266 pages/679 chunks/17 chapters; Biology 252/584/13; Computer 147/347/9; Physics 186/478/9; English 165/520/13. Total 1,016 pages, 2,608 chunks, 61 reviewed chapters. Printed continuing chapter IDs are preserved where applicable.
- Reviewed actual chapter-opening text rather than relying on outdated contents page offsets or per-page PDF bookmarks. Computer model papers after PDF140, Chemistry after PDF261 and English after PDF159 are separated from teaching chapters.
- All 61 chapters passed first/last meaningful-content retrieval with book/chapter/page-range isolation. TypeScript and existing backend regression checks passed.
- New home source adds Class 11/Class 12 tabs and ready-book shortcuts. The final rebuild and paid live generation matrix were not executed: automatic permission review timed out twice. Existing installed APK users can use Start learning -> Class 12 after the backend catalog activation. No new live-answer or new-build success is claimed for this checkpoint.


## Animated explanation workflows and fuller answers
- Added a validated workflow response object (flow or teaching outline, 2–7 localized steps). Every node references a retrieved evidence ID; invalid diagrams are discarded without losing a valid text answer. Processes use arrows; outlines avoid inventing causal arrows.
- Mobile renders the workflow prominently with progressive node fade/draw animation and replay. This is progressive rendering after the validated response, not token-streaming model output. Full response text opens automatically.
- Removed the former 50–80-word instruction; explanatory answers now include numbered steps, supporting detail and recap, with a larger completion budget. Real checks: English 181 words/7 nodes, Urdu 233 words/7 nodes; a live HTTP test returned 260 words/6 nodes.
- Backend regression suite: 23 tests passed. TypeScript passed. Device rendering has not been verified on a physical phone.
- Added restart_server.bat to explicitly reload the running tutor after a backend update. Normal start still avoids duplicate servers; restart refuses to stop a listener whose command is not the expected tutor.
- APK target v0.1.3 / version code 4.

## v0.1.4 — pen-traced workflow whiteboard

Replaced the fade-in workflow cards with native SVG strokes. The pen traverses the actual path distance to draw rounded outlines, connecting lines and arrowheads in order. Teaching outlines use brackets rather than causal arrows. Labels appear only after the outline closes; the board scrolls to the active step. Pause/resume and replay are available, with Urdu labels and explanations retained. Drawing begins after the grounded workflow response arrives; raw model streaming and speech-word synchronization are not implemented.

Validation: TypeScript passed. Geometry checks cover partial line interpolation, sequential strokes, closed outlines, flow arrows versus outline brackets, and 12 narrow/normal phone layouts. `outputs/Turtle-Pen-Drawing-Preview.mp4` renders the actual shared geometry engine; it is explicitly labelled as a preview, not native-phone footage. Native interaction could not be verified on a phone in this session.
Release validation: v0.1.4 APK built successfully; versionCode 5 and APK v2 signature verified. Server API key absent from APK. Artifact: outputs/AI-Voice-Textbook-Tutor-v0.1.4.apk.

## v0.1.5 — narrated lessons and automatic whole-diagram view

Each completed drawing node now waits for its voice explanation before drawing the next node. Once all steps finish, an 800 ms camera transition fits the whole diagram in the board, and the complete written answer is narrated while the overview remains visible. Users can tap nodes to inspect details, switch between full diagram and zoomed view, and replay the lesson with voice. Voice interruption, ending the conversation, leaving the app, or replaying cancels pending narration and stale drawing callbacks. Large answers are split into bounded speech chunks without dropping text. Urdu uses ur-PK-AsadNeural for each explanation and the full answer. Transient Edge TTS disconnects retry within a bounded 18-second rendering budget.

Validation: TypeScript passed; 25 backend tests passed. Geometry tests cover narration gates and whole-diagram fit across 12 layouts. Real React Workflow tests cover voice gating, seven-node overview, zoom controls, replay, cancellation, changing answers and Urdu RTL. App integration tests exercise navigation through question submission, per-step speech, full-answer speech, return to listening, replay and voice interruption in English and Urdu using controlled native/network fixtures. A fresh live grounded Groq Urdu response produced six steps and 220 answer words; all six step audio clips plus the full-answer Asad audio downloaded and decoded successfully. These checks do not constitute physical-phone microphone or speaker verification.

Release: AI-Voice-Textbook-Tutor-v0.1.5.apk, versionCode 6, APK v2 signature verified; server credential absent from APK. Restart the backend with restart_server.bat to load the voice-service retry change, then install the new APK.
