# syntax=docker/dockerfile:1
FROM postgres:17 AS backup
RUN apt-get update && apt-get install -y --no-install-recommends python3 && rm -rf /var/lib/apt/lists/*
COPY workout-postgres/automatic_backup.py /opt/automatic_backup.py
ENTRYPOINT ["python3","-B","/opt/automatic_backup.py"]
CMD ["run"]

FROM node:24-bookworm-slim AS node
FROM python:3.12-slim-bookworm AS assets
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 libatomic1 && rm -rf /var/lib/apt/lists/*
COPY --from=node /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY assets/anatomy/ assets/anatomy/
COPY attribution/ attribution/
COPY database/seeds/*.json database/seeds/
COPY database/alias_sources.json database/exercise-identity.template.js database/
COPY backend/catalogue_additions.py backend/
COPY build_exercise_identity.py ./
COPY frontend/static/ frontend/static/
COPY manual/ manual/
COPY ui/ ui/
COPY tests/ tests/
COPY native/test-profiles-browser.mjs native/
COPY build_shell.py build_anatomy.py build_anatomy_model.mjs build_axo_help.py build_manual.py build_disciplines.py startup_images.py disciplines.py ./
# Rebuild internal links even when the ZIP extractor materialized them as text.
RUN ln -s frontend/static static && ln -s database/seeds/seed_exercises.json seed_exercises.json \
    && ln -s assets/anatomy anatomy && python -B build_shell.py && python -B build_anatomy.py

FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 libatomic1 && rm -rf /var/lib/apt/lists/*
COPY --from=node /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY workout-postgres/requirements.txt ./
RUN pip install --no-cache-dir --only-binary=:all: -r requirements.txt
COPY --from=assets /app/frontend/static/ /app/static/
COPY --from=assets /app/attribution/ /app/attribution/
COPY --from=assets /app/database/seeds/seed_exercises.json /app/seed_exercises.json
COPY database/seeds/exercise_additions.json database/seeds/
COPY backend/*.py backend/community.cjs backend/
COPY server.py disciplines.py startup_images.py ./
COPY workout-postgres/link-social-profile.py workout-postgres/
RUN ln -s ../static backend/static && ln -s ../attribution backend/attribution \
    && ln -s ../seed_exercises.json backend/seed_exercises.json \
    && chmod -R a+rX /app
USER 10001:10001
CMD ["python","server.py","--postgres","--container","--port","8517"]
