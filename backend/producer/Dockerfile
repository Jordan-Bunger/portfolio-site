# Build with `backend/` as Docker build context:
#   docker build -f backend/producer/Dockerfile -t visitors-producer backend
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    PORT=8080

WORKDIR /app

COPY producer/requirements.txt ./producer/requirements.txt
RUN pip install --no-cache-dir -r producer/requirements.txt

COPY shared/ ./shared/
COPY producer/ ./producer/

RUN useradd --create-home --shell /bin/bash appuser && chown -R appuser:appuser /app
USER appuser

EXPOSE 8080

CMD ["sh", "-c", "uvicorn producer.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
