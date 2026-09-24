# Build context is the repo root (D:\sih), referenced from a root
# docker-compose.yml, since this service imports services/common at runtime.
#
#   docker build -f services/optimization-service/Dockerfile -t qfleet-optimization-service .
#
FROM python:3.12-slim

WORKDIR /srv

COPY services/optimization-service/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY services/optimization-service/app ./app
COPY services/common ./common

# data-service's FeaturePipeline is needed at runtime (VoyageRequest ->
# ProcessedFeatures, before calling prediction-service over RPC), but
# both services name their own package `app`, so it can't be copied to
# ./app alongside this service's own package -- copied under a distinct
# name instead. app/optimizer.py's cross-service-import shim looks for it
# at ./data_service_app (see that file's Docker-vs-local-dev path
# resolution), loading it via importlib under a distinct sys.modules key
# rather than a plain import, exactly like prediction-service/train.py's
# equivalent shim.
COPY services/data-service/app ./data_service_app

# app/benchmark.py (the SIH26138 "benchmark quantum-inspired vs.
# conventional methods" deliverable, exposed via POST /benchmark) needs
# prediction-service's physics_model.py and emissions-service's
# emission_factors.py to build its RPC-free synthetic evaluate_fn (see
# that module's "Why NOT RPC for the benchmark" docstring section) --
# same cross-service-copy pattern as data_service_app above, under
# distinct directory names so neither collides with this service's own
# ./app package or with each other.
COPY services/prediction-service/app ./prediction_service_app
COPY services/emissions-service/app ./emissions_service_app

# Mirrors conftest.py's sys.path setup: `common` and `app` both resolve from
# /srv at runtime the same way they resolve from services/optimization-service in tests.
ENV PYTHONPATH=/srv

EXPOSE 8003

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8003"]
