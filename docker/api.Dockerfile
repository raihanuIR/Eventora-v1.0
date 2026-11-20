FROM python:3.12-slim

WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1

COPY apps/api-py/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY apps/api-py/ .

EXPOSE 4000
# create/upgrade the tables, then start the API
CMD ["sh", "-c", "python migrate.py && uvicorn app.main:asgi --host 0.0.0.0 --port 4000"]
