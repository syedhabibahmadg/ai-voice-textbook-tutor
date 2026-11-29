# Textbook answer accuracy

Create `evaluation/questions.json` as a JSON list. Each question must have: id, grade, subject, textbook (actual book ID), question, language, reference_answer, rubric (list of required facts), evidence_quote (exact indexed passage excerpt), evidence_page. Optional chapter limits retrieval. Include varied questions and difficulty from all subjects in English/Urdu; keep a held-out set that is not used to tune prompts.

Run from the project root:

    .venv\Scripts\python.exe scripts\evaluate_accuracy.py --dataset evaluation/questions.json --output evaluation/results.json

The runner verifies every reference quote and book against the local index, executes real answers and records provider/model, citations, latency and failures. It does not use keyword matches or citation presence as proof of correctness.

Review each result against the reference, rubric and original textbook page. Fill `judgment` with correct, incorrect or unanswered, and fill reviewer and review_notes. Mark materially false, missing required facts or unsupported claims incorrect. Mark refusal/no substantive answer unanswered. Prefer independent reviewers for disputed cases.

    .venv\Scripts\python.exe scripts\evaluate_accuracy.py --review evaluation/results.json

Accuracy = correct / all benchmark questions, including unanswered questions. The final benchmark percentage remains null until every question has a completed response and valid human review. Partial reviewed accuracy and review coverage are reported separately. Execution errors are reported, never silently removed from the final denominator. Citation page hit rate is a separate retrieval diagnostic, not answer accuracy. Report dataset size, subject/language distribution, provider/model and review method with any percentage. No accuracy percentage is claimed before evaluation.
