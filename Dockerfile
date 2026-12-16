FROM python:3.11-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend /app/backend
COPY rag /app/rag
COPY deployment/catalog.sqlite3 /app/data/processed/catalog.sqlite3
ENV PYTHONPATH=/app:/app/backend AI_PROVIDER=groq AI_MAX_CONCURRENT=2
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
