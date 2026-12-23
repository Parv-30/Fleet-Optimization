"""FastAPI REST layer for prediction-service.

Loads the three XGBoost regressors trained by train.py (fuel_consumption,
operating_cost, voyage_time) once at import time and serves predictions over
HTTP, mirroring data-service's app/main.py conventions. Exposes:

    GET  /health               -- readiness check (models loaded or not)
    POST /predict               -- ProcessedFeatures -> PredictionResponse
    POST /predict/from-voyage   -- VoyageRequest -> (calls data-service) -> PredictionResponse

/predict/from-voyage is the endpoint optimization-service (Phase 4) will
actually call: it hides the data-service round trip so downstream callers
never need to compute ProcessedFeatures themselves.
"""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path

import httpx
import numpy as np
import xgboost as xgb
from fastapi import FastAPI, HTTPException

from common.schemas import FuelType, PredictionResponse, ProcessedFeatures, VoyageRequest

# --- model directory resolution -------------------------------------------
# This file lives at services/prediction-service/app/main.py both locally and
# inside the Docker image, but the *repo layout around it* differs between
# the two:
#   - Local dev: repo root is 3 parents up from this file
#     (app -> prediction-service -> services -> repo root), and models live
#     at <repo root>/data/models (train.py's DEFAULT_OUTPUT_DIR).
#   - Docker: the Dockerfile's WORKDIR is /srv, and it does
#     `COPY data/models ./data/models` alongside `COPY .../app ./app`, so
#     inside the image the layout is flatter: /srv/app/main.py and
#     /srv/data/models are siblings (only 1 parent up from this file, not 3).
# Rather than branch on an environment variable, just check which candidate
# path actually exists on disk -- this works correctly in both environments
# without needing to know which one we're in, and defaults to the repo-root
# candidate if neither exists yet (so the resulting FileNotFoundError below
# points at the expected local-dev location).
_THIS_FILE_PARENTS = Path(__file__).resolve().parents
# Docker's flatter layout (/srv/app/main.py) only has 2 parents available
# (/srv/app, /srv) -- indexing parents[3] unconditionally raises IndexError
# there, so guard the repo-root candidate's existence check itself.
_REPO_ROOT_MODELS_DIR = (
    _THIS_FILE_PARENTS[3] / "data" / "models" if len(_THIS_FILE_PARENTS) > 3 else None
)
_DOCKER_SIBLING_MODELS_DIR = Path(__file__).resolve().parent.parent / "data" / "models"

if _REPO_ROOT_MODELS_DIR is not None and _REPO_ROOT_MODELS_DIR.exists():
    MODELS_DIR = _REPO_ROOT_MODELS_DIR
elif _DOCKER_SIBLING_MODELS_DIR.exists():
    MODELS_DIR = _DOCKER_SIBLING_MODELS_DIR
else:
    MODELS_DIR = _REPO_ROOT_MODELS_DIR or _DOCKER_SIBLING_MODELS_DIR

# data-service's base URL. Docker Compose sets this to
# http://data-service:8000 for container-to-container networking; local dev
# outside Docker falls back to localhost.
DATA_SERVICE_URL = os.environ.get("DATA_SERVICE_URL", "http://localhost:8000")

logger = logging.getLogger(__name__)

# A raw XGBoost regressor fit directly on fuel_consumption/operating_cost
# has no built-in non-negativity constraint, and this project previously hit
# a real production bug from exactly that: low-speed (~8kt), long-distance,
# LNG-fuelled Ro-Ro voyages produced raw fuel_consumption predictions as
# negative as -44 tonnes, which QPSO/NSGA-II then treated as a dominant,
# near-free candidate and corrupted the Pareto front. Root-cause diagnosis
# (see train.py's `_LOG_TRANSFORMED_TARGETS` comment for the full
# investigation) found this was a target-skew/heteroscedasticity problem --
# fuel_consumption's right tail is ~14x its median, so squared-error loss
# under-constrains the model's behavior in the thin, low-value tail where
# slow-steaming LNG voyages live -- not primarily a data-density gap.
#
# The fix is on the training side: fuel_consumption and operating_cost are
# now fit on log1p(y) and this service inverts with expm1() below
# (`_TARGETS_TRAINED_IN_LOG_SPACE`), which makes a negative *original-scale*
# prediction structurally impossible (expm1(x) >= -1 always, and in practice
# the log-space target the model learns is far better-behaved/less-skewed,
# so it does not push predictions anywhere near that boundary -- see
# train.py for the measured before/after negative-prediction counts).
#
# This floor/logging machinery is KEPT ANYWAY, not deleted, as a defensive
# backstop for two reasons: (1) it is now believed dead code for these two
# targets under normal operation, not verified impossible for every
# conceivable future input/retrain -- a monotone, honest claim is "this
# should no longer trigger", not "this can never trigger again"; (2)
# voyage_time is NOT log-transformed here: train.py fits it with the
# reg:gamma objective, whose log link is applied inside the booster, so
# predictions come out in hours and are positive by construction. The bare
# `max(pred, 0.0)` clamp below is kept only as a backstop. If this warning
# ever fires again for fuel_consumption/operating_cost post-fix, that is a
# real signal something is still wrong (e.g. a retrain that silently dropped
# the log1p transform) and should be investigated, not silenced.
_MIN_PLAUSIBLE_FUEL_CONSUMPTION = 0.01  # tonnes -- effectively "negligible but nonzero"
_MIN_PLAUSIBLE_OPERATING_COST = 0.01  # currency units

# Must mirror train.py's `_LOG_TRANSFORMED_TARGETS` exactly -- this service
# does not import train.py (a standalone offline script, not a package this
# running service depends on; see train.py's own module docstring), so the
# set is replicated here by hand, the same way processed_features_to_row
# above already mirrors train.py's function of the same name. A model saved
# by train.py in log1p space that is predicted from here WITHOUT the
# corresponding expm1() inverse-transform would silently return numbers on
# the wrong scale (e.g. ~4 instead of ~58 tonnes) rather than erroring, so
# keeping this in lockstep with train.py matters.
_TARGETS_TRAINED_IN_LOG_SPACE = frozenset({"fuel_consumption", "operating_cost"})

_MODEL_FILENAMES: dict[str, str] = {
    "fuel_consumption": "fuel_consumption_model.json",
    "operating_cost": "operating_cost_model.json",
    "voyage_time": "voyage_time_model.json",
}


# Every column processed_features_to_row can build. The trained artifacts must
# list exactly these.
SERVING_COLUMNS: tuple[str, ...] = tuple(ProcessedFeatures.model_fields)


def _load_models() -> dict[str, xgb.Booster]:
    """Load all three trained boosters once, at import time.

    xgb.Booster (rather than XGBRegressor) is used at serving time since it
    is the lighter-weight inference-only API and loading via
    `Booster.load_model()` is a direct match for train.py's
    `XGBRegressor.save_model()` output -- XGBoost's native JSON format is
    interchangeable between the two APIs.
    """
    models: dict[str, xgb.Booster] = {}
    for target, filename in _MODEL_FILENAMES.items():
        booster = xgb.Booster()
        booster.load_model(str(MODELS_DIR / filename))
        models[target] = booster
    return models


def _load_feature_columns() -> list[str]:
    with open(MODELS_DIR / "feature_columns.json") as f:
        columns = json.load(f)
    if sorted(columns) != sorted(SERVING_COLUMNS):
        raise RuntimeError(
            f"{MODELS_DIR / 'feature_columns.json'} does not match this code's feature row "
            f"(missing: {sorted(set(SERVING_COLUMNS) - set(columns))}, "
            f"unknown: {sorted(set(columns) - set(SERVING_COLUMNS))}). "
            "Retrain with `python train.py`."
        )
    return columns


def _check_feature_count(models: dict[str, xgb.Booster], columns: list[str]) -> None:
    """Catch a model file left over from a different feature row."""
    for target, booster in models.items():
        if booster.num_features() != len(columns):
            raise RuntimeError(
                f"{target} model expects {booster.num_features()} features, "
                f"feature_columns.json lists {len(columns)}. Retrain with `python train.py`."
            )


_models = _load_models()
_feature_columns = _load_feature_columns()
_check_feature_count(_models, _feature_columns)

app = FastAPI(title="Q-Fleet AI Prediction Service")


def processed_features_to_row(pf: ProcessedFeatures) -> list[float]:
    """ProcessedFeatures -> one feature-matrix row, in feature_columns.json
    order. Mirrors train.py's processed_features_to_row so serving-time
    column ordering can never silently drift from training-time ordering --
    replicated locally rather than imported since train.py is a standalone
    training script, not meant to be imported by the running service.
    """
    values = {
        "distance_km": pf.distance_km,
        "speed_knots": pf.speed_knots,
        "speed_cubed": pf.speed_cubed,
        "cargo_tonnes": pf.cargo_tonnes,
        "cargo_utilization": pf.cargo_utilization,
        "weather_severity": pf.weather_severity,
        "current_speed": pf.current_speed,
        "effective_speed_knots": pf.effective_speed_knots,
        # One-hot vessel_type / fuel_type columns -- see ProcessedFeatures
        # in common/schemas.py and train.py's FEATURE_COLUMNS for why these
        # replaced a single ordinal int per category. Keyed by column name
        # (not positional) and looked up via _feature_columns (loaded from
        # feature_columns.json, written by train.py), so this dict does not
        # need to be listed in any particular order itself -- correctness
        # only requires every name train.py could have written to also be
        # present here, which it is (mirrors train.py's FEATURE_COLUMNS
        # field-for-field).
        "vessel_type_container": float(pf.vessel_type_container),
        "vessel_type_bulk_carrier": float(pf.vessel_type_bulk_carrier),
        "vessel_type_tanker": float(pf.vessel_type_tanker),
        "vessel_type_ro_ro": float(pf.vessel_type_ro_ro),
        "vessel_type_general_cargo": float(pf.vessel_type_general_cargo),
        "fuel_type_hfo": float(pf.fuel_type_hfo),
        "fuel_type_diesel": float(pf.fuel_type_diesel),
        "fuel_type_lng": float(pf.fuel_type_lng),
        "fuel_type_methanol": float(pf.fuel_type_methanol),
        "fuel_type_hydrogen": float(pf.fuel_type_hydrogen),
        "fuel_type_ammonia": float(pf.fuel_type_ammonia),
        "fuel_type_shore_power": float(pf.fuel_type_shore_power),
    }
    return [values[column] for column in _feature_columns]


def _floor_prediction(target: str, raw_value: float, floor: float, row: list[float]) -> float:
    """Clamp a raw model prediction to a non-negative, non-zero-looking
    floor, logging a warning when the raw value was actually negative (a
    genuine model misprediction, not a normal rounding-to-zero case).

    See the module-level comment above `_MIN_PLAUSIBLE_FUEL_CONSUMPTION`
    for why this floors at a small epsilon rather than exactly 0.0, and why
    the negative case is logged rather than clamped silently.
    """
    if raw_value < 0:
        logger.warning(
            "prediction-service: raw %s prediction was negative (%.6f); "
            "flooring to %.6f. This indicates a model misprediction, not a "
            "genuine near-zero voyage cost -- input feature row: %s",
            target,
            raw_value,
            floor,
            dict(zip(_feature_columns, row)),
        )
        return floor
    return max(raw_value, floor) if raw_value < floor else raw_value


def _predict_from_row(row: list[float]) -> PredictionResponse:
    dmatrix = xgb.DMatrix([row], feature_names=_feature_columns)
    raw_predictions = {target: float(model.predict(dmatrix)[0]) for target, model in _models.items()}
    # Invert train.py's log1p fit for the two targets trained in log space
    # (see `_TARGETS_TRAINED_IN_LOG_SPACE` above) -- expm1 is log1p's exact
    # inverse (expm1(log1p(y)) == y), so this recovers the original
    # tonnes/currency scale the rest of this service (and every downstream
    # consumer: the optimizer, the Report page) expects. voyage_time was
    # never transformed and passes through unchanged.
    predictions = {
        target: (
            float(np.expm1(value)) if target in _TARGETS_TRAINED_IN_LOG_SPACE else value
        )
        for target, value in raw_predictions.items()
    }
    return PredictionResponse(
        fuel_consumption=_floor_prediction(
            "fuel_consumption", predictions["fuel_consumption"], _MIN_PLAUSIBLE_FUEL_CONSUMPTION, row
        ),
        operating_cost=_floor_prediction(
            "operating_cost", predictions["operating_cost"], _MIN_PLAUSIBLE_OPERATING_COST, row
        ),
        # voyage_time has no analogous "genuinely bad misprediction" finding
        # from the diagnosis (the bug was specific to fuel_consumption /
        # operating_cost going negative for LNG/hydrogen at low speed) and
        # a floor of exactly 0.0 hours is physically sensible (a
        # zero-distance leg legitimately takes ~0 time), so it keeps the
        # simple non-negativity clamp rather than an epsilon floor.
        voyage_time=max(predictions["voyage_time"], 0.0),
    )


async def _fetch_features(request: VoyageRequest) -> ProcessedFeatures:
    """Call data-service's /features endpoint over HTTP. Raises
    HTTPException(502) on connection failure or a non-200 response -- no
    retry logic, a clear error is enough for a hackathon demo."""
    url = f"{DATA_SERVICE_URL}/features"
    try:
        async with httpx.AsyncClient() as client:
            response = await client.post(url, json=request.model_dump(mode="json"), timeout=10.0)
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"data-service request failed: {exc}") from exc

    if response.status_code != 200:
        raise HTTPException(
            status_code=502,
            detail=f"data-service returned {response.status_code}: {response.text}",
        )

    return ProcessedFeatures(**response.json())


@app.get("/health")
async def health() -> dict[str, object]:
    return {"status": "ok", "models_loaded": len(_models) == len(_MODEL_FILENAMES)}


@app.post("/predict", response_model=PredictionResponse)
async def predict(features: ProcessedFeatures) -> PredictionResponse:
    row = processed_features_to_row(features)
    return _predict_from_row(row)


@app.post("/predict/from-voyage", response_model=PredictionResponse)
async def predict_from_voyage(request: VoyageRequest) -> PredictionResponse:
    # FuelType.SHORE_POWER cannot propel a voyage leg -- see
    # physics_model.py's module docstring and compute_physics_labels'
    # docstring (this served model was trained exclusively on legs that
    # picked a real propulsion fuel; asking it to predict a shore-power
    # "propulsion" outcome would silently return a meaningless number from
    # the always-0 fuel_type_shore_power training column rather than a
    # real answer). Rejected here, at the request boundary, with the same
    # reasoning offline training enforces via physics_model.py's ValueError,
    # rather than letting it reach the model as a well-formed-looking but
    # physically nonsensical prediction.
    if request.fuel_type is FuelType.SHORE_POWER:
        raise HTTPException(
            status_code=422,
            detail=(
                "FuelType.SHORE_POWER cannot be used as a voyage's propulsion fuel -- "
                "shore power only covers a berthed vessel's auxiliary/hotel electrical "
                "load via the port grid, it cannot propel a ship underway."
            ),
        )
    features = await _fetch_features(request)
    row = processed_features_to_row(features)
    return _predict_from_row(row)
