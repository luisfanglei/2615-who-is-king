FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1
WORKDIR /app

COPY . /app
EXPOSE 8000

CMD ["python", "server.py", "--host", "0.0.0.0", "--port", "8000"]
