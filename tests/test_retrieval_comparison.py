from scripts.compare_retrieval import metrics


def test_reference_hit_does_not_count_as_answer_correctness():
    result = metrics([{'arm': 'legacy', 'language': 'Urdu', 'http_status': 200,
                       'reference_page_hit': True, 'judgment': None}])['legacy']['Urdu']
    assert result['reference_page_recall_at_5_percent'] == 100
    assert result['whole_answer_accuracy_attempts_percent'] is None


def test_errors_stay_in_accuracy_denominator_and_languages_are_separate():
    rows = [
        {'arm': 'pinecone', 'language': 'English', 'http_status': 200,
         'judgment': 'correct', 'retrieval_ms': 100, 'elapsed_ms': 1000, 'reference_page_hit': True},
        {'arm': 'pinecone', 'language': 'English', 'http_status': 200,
         'judgment': 'incorrect', 'retrieval_ms': 200, 'elapsed_ms': 3000, 'reference_page_hit': True},
        {'arm': 'pinecone', 'language': 'English', 'http_status': 503, 'reference_page_hit': False},
        {'arm': 'pinecone', 'language': 'Urdu', 'http_status': 200, 'judgment': 'correct', 'reference_page_hit': True},
    ]
    result = metrics(rows)['pinecone']
    assert result['English']['whole_answer_accuracy_attempts_percent'] == 33.33
    assert result['English']['whole_answer_accuracy_returned_percent'] == 50
    assert result['English']['end_to_end_answer']['mean_ms'] == 2000
    assert result['English']['end_to_end_answer']['p95_ms'] == 3000
    assert result['Urdu']['whole_answer_accuracy_attempts_percent'] == 100


def test_no_accuracy_claim_when_even_one_returned_answer_is_unreviewed():
    rows = [dict(arm='legacy', language='English', http_status=200, judgment='correct'),
            dict(arm='legacy', language='English', http_status=200, judgment=None)]
    assert metrics(rows)['legacy']['all']['whole_answer_accuracy_attempts_percent'] is None
