# Ten-device LAN pilot

## English offline speech update (December 1, 2026)

The group launcher now enables Windows offline English speech. Groq still handles transcription and answers; only speech synthesis runs offline. Requires installed Windows English voices and ffmpeg. Urdu remains dependent on online speech and is not verified for ten concurrent users. This Windows fallback is not supported on a Linux Docker host.

Latest report: `evaluation/offline-english-ten.json`. Ten concurrent English recorded-audio turns across Computer, Biology, Chemistry and Physics completed 10/10, including full-answer MP3 generation and download. This is one simulated HTTP burst, not ten physical-phone playback tests or sustained-capacity proof. Run again with `LOAD_TEST_LANGUAGE=English` to reproduce with the existing load-test command. Use the address printed by your launcher.

1. Connect the laptop and phones to the same Wi-Fi.
2. Run `start_three_groups.bat` on the laptop and leave its window open. It starts three isolated account groups on ports 8000, 8001 and 8002.
3. Install the Android preview and use the printed laptop IP. Assign four phones to port 8000, three to port 8001 and three to port 8002.

Set GROQ_API_KEY, GROQ_API_KEY_GROUP_B and GROQ_API_KEY_GROUP_C in the ignored backend/.env file before starting the three groups. Each group uses only its assigned account. A quota failure never sends that request to another account. Same-account quota reset waits are bounded to 60 seconds. This does not guarantee ten simultaneous successful conversations.

No mobile UI update is needed for this backend change. Each turn carries its own textbook, chapter, query, language and conversation history. The backend does not share a global conversation between phones.

## Scheduling

The single server process admits 2 answer requests and 2 transcription requests at once. Each route has 10 waiting slots. Overflow returns HTTP 429 with Retry-After; queue timeout returns HTTP 503. Catalog, health and queue-status calls do not wait behind answer work. Speech synthesis uses 2 workers with 12 total slots, fallback speech, and a 64 MiB bounded audio cache.

Queue status: `/api/v1/capacity`. Responses include `X-Request-ID` and `X-Queue-Wait-Ms` for diagnosis. Counts refer to handled HTTP requests, not correct answers or successful AI conversations.

## Measured pilot results

The HTTP retrieval test at 10 concurrent simulated clients completed 30/30 requests, with p95 latency 0.297 seconds. These are laptop-local retrieval measurements.

The original single-account 10-client voice burst completed 1/10 full turns. After three isolated account groups, bounded quota waits, technical-term transcription hints and speech fallback circuit handling, the final burst completed 8/10 full turns. Transcription completed for all ten. One answer was not grounded and one answer returned HTTP 503. Successful full-turn durations ranged from 13.19 to 63.84 seconds (median 30.23 seconds), including generating and downloading all answer audio; this is not first-audio latency or answer accuracy. English and Urdu samples covered four subjects. Ten-user sustained voice capacity is not established. Start the pilot with staggered questions and retain failures during testing.

Reports: `evaluation/classroom-retrieval.json`, `evaluation/classroom-ten-voice.json` (baseline) and `evaluation/three-group-voice-final.json` (latest). These are simulated HTTP clients, not measurements from ten physical phones, and do not measure sustained usage or microphone playback quality. Speech caches may be used.

These historical runs used local datasets. Raw reports and provider credentials stay outside the repository. Index Class 11 Computer, Biology, Chemistry and Physics before running the voice checks.

## Reproduce

```powershell
.venv\Scripts\python.exe scripts\load_test_laptop.py --base http://127.0.0.1:8000 --output evaluation/classroom-retrieval.json
.venv\Scripts\python.exe scripts\load_test_voice.py --bases http://127.0.0.1:8000,http://127.0.0.1:8001,http://127.0.0.1:8002 --users 10 --output evaluation/three-group-voice-final.json
```

The voice check uses the configured provider and consumes its request/token quota. Report failed turns as failures. Request queues cannot increase external provider quota.
