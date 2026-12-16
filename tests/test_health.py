from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_empty_catalog_ignores_imported_manifest_counts(tmp_path, monkeypatch):
    from rag import ingest
    from app import catalog
    monkeypatch.setattr(ingest, 'DATA', tmp_path)
    manifest = tmp_path / 'manifest.json'
    manifest.write_text('[{"id":"demo","grade":11,"subject":"Biology","chunk_count":7,"status":"indexed"}]')
    monkeypatch.setattr(catalog, 'MANIFEST', manifest)
    assert client.get('/api/v1/grades').json() == []
    assert catalog.books()[0]['status'] == 'awaiting_download'


def test_health() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_classroom_catalog_only_lists_available_senior_books(monkeypatch):
    monkeypatch.setattr('app.main.books', lambda: [
        {'grade': 9, 'subject': 'Physics', 'chunk_count': 11},
        {'grade': 10, 'subject': 'Biology', 'chunk_count': 8},
        {'grade': 11, 'subject': 'Math', 'chunk_count': 100},
        {'grade': 12, 'subject': 'Math', 'status': 'awaiting_download'},
        {'grade': 12, 'subject': 'English', 'chunk_count': 77},
    ])
    assert client.get('/api/v1/grades').json() == [11, 12]
    assert client.get('/api/v1/subjects?grade=10').json() == []
    assert client.get('/api/v1/subjects?grade=12').json() == ['English']
    assert client.get('/api/v1/textbooks?grade=12&subject=Math').json() == []
