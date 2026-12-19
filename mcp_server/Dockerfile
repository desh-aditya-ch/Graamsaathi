FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
ENV PORT=8001
EXPOSE 8001
# Settings come from the environment (docker run --env-file .env ...), never baked into the image.
CMD gunicorn -w 2 -b 0.0.0.0:${PORT} --access-logfile - app:app
