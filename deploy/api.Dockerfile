FROM python:3.12-slim
WORKDIR /srv
COPY pyproject.toml ./
RUN pip install --no-cache-dir \
    fastapi "uvicorn[standard]" sqlalchemy alembic "psycopg[binary]" \
    pydantic pydantic-settings python-multipart PyJWT argon2-cffi webauthn pyotp httpx sse-starlette
COPY app ./app
COPY alembic ./alembic
COPY alembic.ini ./
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
