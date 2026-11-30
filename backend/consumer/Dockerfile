# Build with `backend/` as Docker build context:
#   docker build -f backend/consumer/Dockerfile -t visitors-consumer backend
# Run as Cloud Run Job with bounded drain args:
#   --args="--max-runtime-seconds,55,--idle-exit-seconds,10"
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app

WORKDIR /app

COPY consumer/requirements.txt ./consumer/requirements.txt
RUN pip install --no-cache-dir -r consumer/requirements.txt

COPY shared/ ./shared/
COPY consumer/ ./consumer/

RUN useradd --create-home --shell /bin/bash appuser && chown -R appuser:appuser /app
USER appuser

ENTRYPOINT ["python", "-m", "consumer.consumer"]
CMD ["--max-runtime-seconds", "55", "--idle-exit-seconds", "10"]
