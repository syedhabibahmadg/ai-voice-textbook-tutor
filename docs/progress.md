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


## Tutor Studio v0.3.0 — separate app, visual lessons and microphone control

Tutor Studio uses package `com.gillanigames.voicetextbooktutor.studio`, with a book-and-voice launcher icon. The original `com.gillanigames.voicetextbooktutor` remains installed independently, with its existing data. Both use the same backward-compatible backend routes. New fields are optional for older clients.

Added filled, pen-traced concept illustrations for computer, apple, atom, cell, plant, circuit, book and bulb, with safe bounded metadata instead of generated executable code. Colors appear after outlines close. The current illustration pulses only during actual narration; each step still waits for its full spoken explanation. Illustrations are labelled as concept symbols, not exact textbook figures. Other topics retain the process/outline diagram. Fullscreen review, step inspection, selected-step playback, drawing speed control and automatic whole-diagram fit remain available.

A floating microphone on/off button independently controls input. Muting input discards the current unsubmitted recording and does not stop the tutor's explanation. Enabling input during playback resumes interruption monitoring. Text-only reading does not activate the microphone. Silence detection now waits 800 ms instead of 1000 ms. Voice preparation prefetches one step ahead and coalesces duplicate prefetch/playback requests; cancellation clears abandoned requests. Cloud/network delay cannot be eliminated.

Language switching cancels stale speech and requests, clears the old-language answer, and regenerates the latest question in the chosen language. English output is validated across answer and diagram text; Urdu keeps technical English terms in Latin spelling. Urdu Asad synthesis uses +10% rate and a voice/rate-aware cache key. English falls back to en-US-GuyNeural when a device speech engine is absent or fails. Old text-only synthesis requests continue to default to Urdu. Voice failures preserve the lesson and offer retry or text continuation. Full displayed paragraphs are spoken, without repeating the entire answer a second time when all numbered sections have already been narrated.

Validation: TypeScript, geometry/illustration tests, real React Workflow tests, App integration tests (including mic off while narration continues, replay, interruption, language switching, full-answer reading and English cloud fallback), and backend tests pass. Live backend checks verified English-only output and Urdu with Latin technical terms. Earlier native BlueStacks testing verified the filled process shapes, full paragraph narration, retry recovery and automatic zoom-out. Latest native package installation and feature checks are recorded separately in release verification artifacts. No video work was performed after the user cancelled recording.


## v0.3.1 — step-specific scenes instead of repeated generic icons

The broad Software/computer keyword fallback was making the same computer repeat across an entire lesson. Selection now prioritizes the action in the step label. Requirements use a checklist, analysis uses a chart, design uses a blueprint, coding uses an editor, testing uses a check/magnifier, deployment uses upload/release and maintenance uses a gear/tool. Database, network, leaf and seed scenes were added as well. Scientific genetic code and ethical codes are explicitly excluded from the programming-scene rule. Repeated generic objects are shown once rather than replaced with unrelated decorative pictures.

The client also resolves scenes from labels when connected to an older backend. The backend adds scene as optional metadata while keeping the legacy visual values unchanged, so older installed apps do not receive unsupported illustration IDs. Existing colors, step narration gating, full-paragraph playback, mic controls and fullscreen inspection are preserved.

Validation: 30 backend tests passed; TypeScript and App/Workflow integration suites passed. Scene selection tests cover English and Urdu, six distinct SDLC actions, repeated-object suppression, excluded code meanings, geometric bounds and distinct filled drawings on narrow and normal phone widths. Native testing was not resumed after the user stopped Computer Use. The signed v0.3.1 APK remains an update to Tutor Studio, installed separately from the original tutor app.


## v0.4.0 — subject-aware lessons and computed mathematics

Added a bounded library of subject-specific traced scenes for Biology (DNA, division, heart, neuron, photosynthesis/light reactions/Calvin cycle and respiration), Chemistry (molecules, bonding, electron sharing/transfer/polarity, reactions, lab solution and periodic-table schematic), Physics (forces, motion, waves, lenses, magnets and energy), English (sentence structure, story arc and comparison), and Math (triangle, fraction and number line). Scenes are symbolic concept aids, never exact chemical configurations, measured ray diagrams or anatomical figures. Matching uses the textbook subject and the actual step label/detail; it no longer sends non-computing analysis/testing to computing illustrations. New scene metadata preserves legacy visual IDs. A live Urdu sample exposed a substring collision between بدلتے and دل; explicit word separators now prevent it. Light reactions and Calvin cycle, and electron sharing, transfer and polarity have distinct drawings.

The model can supply concise board notation for an evidenced reaction, numeric substitution or actual grammar example. The board and fullscreen view reserve separate areas for image, label and notation, including narrow phone layouts. Narration continues to use complete answer sections.

Home now offers Math · Solve & draw. A local bounded AST/Fraction solver supports arithmetic, fractions and one-variable linear/quadratic equations. It shows given expression, simplification, rearrangement/formula, solution and substitution/residual check. Arithmetic also displays actual intermediate operations (for example 3+5=8, then 8×2=16); each operation has a localized teaching explanation rather than a repeated generic sentence. Equations trace a graph using 81 computed points, with real roots marked. It supports common spoken English/Urdu operators and digits; Math textbook voice-chat routes explicit supported expressions through the same solver. This output is labelled as a local calculation, with no invented textbook citation. Unsupported calculus, functions, systems and degree > 2 remain unsupported, explicitly described in the UI. There is no eval, arbitrary user code or cloud dependency for these computations.

Validation: 71 backend tests passed, including localized input rejection, degree/resource limits, exact fractions, negative/no/repeated/irrational roots, 70 generated linear equations, graph samples, Math chat book validation, subject rules and backend/client rule parity. Real React MathLab/Workflow/MathPlot tests cover voice gating, voice-off continuation, equations, graph reveal, Urdu switching, failure cleanup and teardown. Subject geometry tests cover 28 distinct scenes and image/notation separation at narrow phone widths. Existing App voice/language/microphone regression tests and TypeScript checks pass. Source geometry contact sheet was inspected locally.

Live Class 11 book checks: English and Urdu Biology and English Chemistry produced cited workflows. This exposed the Urdu heart-matching bug and missing phase-specific scenes, which were fixed and regression tested locally. Further Chemistry Urdu, Physics and English live attempts encountered Groq 429 rate limits; do not report those as successful end-to-end cloud tests. Math English/Urdu book chat was successfully computed locally without cloud. No latest native device/BlueStacks interaction or video recording was performed.

Release: Tutor Studio 0.4.0, Android versionCode 5, same Studio package/signing identity, separately installed from the original tutor. Restart the laptop backend for the new /api/v1/math/solve route and scene rules; use the current URL displayed by the launcher in Settings.


## v0.4.1 — voice-only subject testing

Home has a Test voice lessons entry with class selection and Biology, Chemistry, Physics, English, Math and Computer buttons. It selects a ready book and opens a whole-book test automatically; the current book's conversation also has its own subject test button. Test another subject returns to the test selector. There are 22 distinct prerecorded English/Urdu MP3s across Class 11/12; Class 12 Math is disabled because no book is installed. Roman Urdu uses the English question recording and preserves the selected Roman Urdu reply setting. Each sample is synthesized once, stored locally and served without regeneration latency. The endpoint uses bounded subject/grade/language values and preserves the legacy Computer sample URL.

Tests play the actual sample audio before sending that file to the real transcription path. Answers are not canned: retrieval, generation, diagrams and narration use the ordinary pipeline. Tests keep microphone input off, skip permission requests, hide response text initially, and return to Ready at completion. Optional text review and ordinary Talk again remain available. Selecting a demo from a chapter first moves into whole-book scope. Leaving the screen aborts pending book/transcription/answer work and stops audio.

Validation: 75 backend tests pass, including all 22 unique audio assets/endpoints, sample format/duration checks, invalid path/grade/language rejection, old URL compatibility and both Math spoken questions. TypeScript passes. App integration tests run all six subjects in English/Urdu with controlled audio/network fixtures, verifying sample URL, transcription language, book/subject selection, live lesson callbacks, repeat readiness and zero microphone permission/recording. These fixture tests do not assert actual cloud answer quality. No video or native BlueStacks control was performed.

Release: Tutor Studio 0.4.1, versionCode 6, same Studio application/signing identity. Backend restart is required for the new subject-specific sample route.

Live recorded Math tests: English audio was transcribed by real Groq Whisper and computed locally as x = 4. Urdu Whisper joined جمع تین into جماعتین, initially causing the equation to fall through into textbook retrieval. Added a narrow repair inside explicit x equations only, with a regression test, so that transcription also computes locally. This does not bypass transcription or substitute a canned answer.


## v0.4.2 — introductory paragraph, numbered teaching, concluding paragraph

The screenshot exposed missing opening/closing paragraphs and a wrong Light absorption/Carbon fixation mapping. The backend now asks for explicit localized introduction and conclusion fields, extracts existing headings when supplied only in the answer, and separates the recap before matching numbered sections. Workflow labels are cleaned of list numbers; section matching checks their headings and searches for the correct section instead of trusting an incorrect answer_section. If no section matches, the step's own detail is used. Supported existing step sentences provide bounded localized paragraph fallbacks without a second AI call. Written answers are assembled in opening/points/closing order, with the conclusion once, and structured answers are not sliced before their ending.

The client displays the introductory paragraph and hides the board until its narration finishes. Each teaching step then draws and speaks its complete explanation. After the final step, the full drawing and a separate concluding paragraph appear; the actual conclusion is narrated once instead of a generic diagram-ready line or the whole answer repeated. Replay, voice failure continuation and interruption use the same state transitions. Worked Math lessons now have the same opening and closing paragraphs, and their final-result card waits until the ending. Diagram and fullscreen labels also strip redundant numbering from older servers.

Validation: 89 backend tests pass. New regressions cover plain/Markdown/inline recap headings, missing and explicit English/Urdu/Roman Urdu paragraphs, swapped section numbers, label/detail alignment, clean numbering and Math opening/ending. Real React App tests verify English/Urdu opening narration before enabled drawing, point narration and conclusion exactly once. Workflow tests verify opening-only screen before drawing, recap after points and no double numbering. MathLab tests verify the introductory paragraph before any SVG drawing, voice-off continuation and final graph. Existing microphone, voice test, language, replay, drawing and TypeScript checks pass. Latest native BlueStacks testing was not performed; no video work was done.

Release: Tutor Studio 0.4.2, versionCode 7, same Studio package/signing identity. Backend restart is required to supply the new structured paragraphs.
