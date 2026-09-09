# Build from the repository root; an /embed-worker-only context loses the
# authoritative shared/legal files. The worker remains subject to review.
FROM python:3.11.12-slim-bookworm@sha256:dbf1de478a55d6763afaa39c2f3d7b54b25230614980276de5cacdde79529d0c
WORKDIR /app/embed-worker
COPY embed-worker/ ./
COPY shared/legal/ /app/shared/legal/
RUN python -c "from legal_release import assert_legal_release_ready; assert_legal_release_ready()"
RUN pip install --no-cache-dir -r requirements.txt
ENV PYTHONUNBUFFERED=1
CMD ["sh", "-c", "exec uvicorn rora_embed_worker:app --host 0.0.0.0 --port ${PORT:-8000}"]
