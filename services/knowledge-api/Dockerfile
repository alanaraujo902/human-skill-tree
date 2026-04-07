FROM python:3.12-slim-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Monorepo layout inside the image
COPY DeepTutor/requirements.txt /app/DeepTutor/requirements.txt
RUN pip install --no-cache-dir -r /app/DeepTutor/requirements.txt

COPY services/knowledge-api/requirements.txt /app/services/knowledge-api/requirements.txt
RUN pip install --no-cache-dir -r /app/services/knowledge-api/requirements.txt

COPY DeepTutor /app/DeepTutor
COPY services/knowledge-api /app/services/knowledge-api

ENV PYTHONPATH=/app/DeepTutor
ENV KNOWLEDGE_BASE_DIR=/data/knowledge_bases

WORKDIR /app/DeepTutor

EXPOSE 8100

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8100", "--app-dir", "/app/services/knowledge-api"]
