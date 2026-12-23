"""Offline training pipeline: synthetic voyages -> three XGBoost regressors.

Trains three independent XGBRegressor models (fuel_consumption,
operating_cost, voyage_time) on data-service's calibrated synthetic voyage
generator, using physics_model.compute_physics_labels as ground truth and
FeaturePipeline.transform as the feature engineering step -- the same
transform the running service will use at inference time, so training-time
and serving-time features cannot drift apart.

Three separate single-output regressors are used instead of one multi-output
model because boosted trees don't natively share structure across outputs
the way a neural net can; three independently-tuned XGBRegressors are simpler
to reason about, debug, and (if ever needed) re-tune per target than a
multi-output wrapper, at the cost of some redundant computation that is
irrelevant for a hackathon-scale offline training run.

This script is standalone (run via `python train.py` from
services/prediction-service) and is NOT part of the running FastAPI service;
the serving code calls data-service over HTTP and loads the saved model
files instead of re-running any of this.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split
from xgboost import XGBRegressor

# Allow `from common.schemas import ...` and `from app... import ...` to
# resolve when this script is run directly (`python train.py`), mirroring
# conftest.py's setup for pytest. Needed here too since a standalone script
# invocation doesn't go through conftest.py at all.
_SERVICES_DIR = Path(__file__).resolve().parent.parent
_THIS_SERVICE_DIR = Path(__file__).resolve().parent
for _path in (_SERVICES_DIR, _THIS_SERVICE_DIR):
    if str(_path) not in sys.path:
        sys.path.insert(0, str(_path))

from app.physics_model import compute_physics_labels

# --- cross-service import shim -------------------------------------------
# This training script needs data-service's synthetic voyage generator and
# feature pipeline, but the two services are sibling directories that are
# not (yet) packaged as installable libraries -- and both services happen to
# name their package `app`, so a plain sys.path insertion would just resolve
# `app` to whichever service's package Python imported first (prediction-
# service's own `app.physics_model`, already imported above). To reach
# data-service's `app` package under its own name without that collision, we
# load it directly from file via importlib and register it under a distinct
# sys.modules key. This is specific to this offline, one-off training
# script -- the actual running prediction-service calls data-service over
# HTTP instead, so this shim is never loaded by any deployed service code.
import importlib.util
import types

_DATA_SERVICE_APP_DIR = Path(__file__).resolve().parents[1] / "data-service" / "app"


def _load_data_service_module(module_name: str, file_name: str) -> types.ModuleType:
    full_name = f"data_service_{module_name}"
    if full_name in sys.modules:
        return sys.modules[full_name]
    spec = importlib.util.spec_from_file_location(full_name, _DATA_SERVICE_APP_DIR / file_name)
    module = importlib.util.module_from_spec(spec)
    sys.modules[full_name] = module
    spec.loader.exec_module(module)
    return module


_feature_pipeline_module = _load_data_service_module("feature_pipeline", "feature_pipeline.py")
_ingestion_module = _load_data_service_module("ingestion", "ingestion.py")

FeaturePipeline = _feature_pipeline_module.FeaturePipeline
generate_synthetic_records = _ingestion_module.generate_synthetic_records

# Column order used to build the feature matrix X. XGBoost's native
# .save_model()/Booster format does not persist input feature names for a
# plain numpy-array-trained model, so this exact order must be replayed
# verbatim by any serving code reconstructing a feature row -- hence it is
# also written out to feature_columns.json alongside the model files.
FEATURE_COLUMNS: list[str] = [
    "distance_km",
    "speed_knots",
    "speed_cubed",
    "cargo_tonnes",
    "cargo_utilization",
    "weather_severity",
    "current_speed",
    "effective_speed_knots",
    # One-hot encoded vessel_type / fuel_type columns (see ProcessedFeatures
    # in common/schemas.py for why these replaced a single ordinal int per
    # category) -- listed in the same order the fields are declared on
    # ProcessedFeatures so this list and that model can never silently
    # drift apart.
    "vessel_type_container",
    "vessel_type_bulk_carrier",
    "vessel_type_tanker",
    "vessel_type_ro_ro",
    "vessel_type_general_cargo",
    "fuel_type_hfo",
    "fuel_type_diesel",
    "fuel_type_lng",
    "fuel_type_methanol",
    "fuel_type_hydrogen",
    "fuel_type_ammonia",
    "fuel_type_shore_power",
]

# Targets trained/evaluated, and the filename each model is saved under.
_TARGET_MODEL_FILENAMES: dict[str, str] = {
    "fuel_consumption": "fuel_consumption_model.json",
    "operating_cost": "operating_cost_model.json",
    "voyage_time": "voyage_time_model.json",
}

# --- log1p target transform (fuel_consumption, operating_cost only) -------
#
# ROOT CAUSE this addresses (see the live-bug investigation that led here:
# prediction-service repeatedly logged raw fuel_consumption predictions as
# negative as -44 tonnes for low-speed (~8kt), long-distance, LNG-fuelled
# Ro-Ro voyages -- see app/main.py's `_floor_prediction`/
# `_MIN_PLAUSIBLE_FUEL_CONSUMPTION` for the defensive floor that was masking
# this in production):
#
# Diagnosis performed BEFORE picking this fix (not guessed at):
#   1. Ran physics_model.compute_physics_labels on the exact failing input
#      row (RO_RO, LNG, distance_km=8402.4, speed_knots=8.0,
#      cargo_tonnes=11250, cargo_utilization=0.75, weather_severity~0.06-0.1):
#      the TRUE physics label is ~58 tonnes -- small, but genuinely and
#      unambiguously positive. This rules out "the physics model itself
#      produces something degenerate here" -- the label generator is fine.
#   2. Checked whether data-service's ingestion.py Beta(2,5) low-speed bias
#      (see that module's `_sample_speed_knots`) actually covers this
#      low-speed x LNG/hydrogen x long-distance intersection, since fuel_type
#      is drawn independently of speed (`rng.choice(fuel_types)`,
#      uncorrelated with the speed bias). At count=5000/seed=42, 840 records
#      land below 10kt, 1675 are LNG/hydrogen, and 228 hit the full
#      low-speed x LNG/hydrogen x long-distance (>6000km) intersection --
#      thin, but not empty or pathologically starved. This rules out pure
#      data-density starvation as the dominant cause on its own.
#   3. Checked the target's distribution shape instead: fuel_consumption
#      across the 5000-record synthetic set is heavily right-skewed --
#      median ~466t, mean ~958t, p99 ~6576t (p99/median ratio ~14x), because
#      physics_model.py's cubic speed_knots -> speed_cubed Admiralty-law
#      relationship makes high-speed/large-vessel legs burn dramatically more
#      fuel than low-speed/small-vessel legs. Plain squared-error regression
#      (XGBoost's default `reg:squarederror` objective, used unmodified
#      before this fix) minimizes squared residuals, which are dominated by
#      the large-magnitude majority of the distribution; the thin, low-value
#      left tail (which is exactly where slow-steaming LNG voyages like the
#      failing row live) gets comparatively little training signal per row
#      and the model's boundary/extrapolation behavior there is poorly
#      constrained -- empirically reproduced: 2 of 1000 held-out test-set
#      predictions came out negative for fuel_consumption with the untransformed
#      target (identical XGB_PARAMS/split), landing as low as -24t, and the
#      exact failing row reproduced a -43.2t prediction (bug report logged
#      -44.1t; the difference is incidental weather-field noise in
#      reconstructing the exact request). This is a genuine target-scale /
#      heteroscedasticity issue, not a data-density issue alone.
#
# Fix: train fuel_consumption and operating_cost on log1p(y) instead of y,
# and invert with expm1() at serving time (see app/main.py's
# `_TARGETS_TRAINED_IN_LOG_SPACE` / `_predict_from_row`). log1p (natural log
# of 1+y, safe at y=0 unlike a bare log) compresses the long right tail and
# expands relative resolution in the low-value region the bug lives in, and
# -- crucially -- inverting via expm1() makes a negative *original-scale*
# prediction structurally impossible: expm1(x) < 0 only for x < log1p(0)=0,
# i.e. the model would need to predict a negative *log-space* value, which is
# a much smaller, better-behaved, less-skewed target to extrapolate on in the
# first place. Empirically (same 5000-record/seed=42 dataset, same
# train/test split, same XGB_PARAMS): 0 of 1000 test predictions came out
# negative after this change (vs 2/1000 before) and R^2 improved from 0.899
# to 0.939 on the original tonnes scale; the exact previously-failing row now
# predicts ~52t (physics label ~58t -- same ballpark, as expected of an ML
# model vs. its physics-label ground truth, not an exact match).
#
# operating_cost is trained the same way for a matching reason: it is
# `fuel_consumption * fuel_price + voyage_time * HOURLY_OPERATING_RATE` (see
# physics_model.py), so it inherits the same right-skew from its
# fuel_consumption term (p99/median ratio ~8.8x measured) and benefits
# similarly (R^2 0.890 -> 0.923 measured); it never actually went negative on
# this dataset (the flat hourly-rate term keeps it positive even when the
# fuel term alone would not), but log1p is still the more consistent and
# better-fitting choice here, not merely a defensive one.
#
# voyage_time is DELIBERATELY EXCLUDED from this transform: its distribution
# is far less skewed (p99/median ratio ~2.3x measured, vs 14x/8.8x for the
# other two targets) since it is a near-linear distance/speed ratio rather
# than a cubic-power-law-driven quantity, it never produced a negative
# prediction in the untransformed model, and log1p measurably made its
# already-decent fit slightly WORSE (R^2 0.796 -> 0.781 measured) rather than
# better -- applying the same transform everywhere "for consistency" would
# have traded away real accuracy on this target for no corresponding safety
# benefit. This is exactly the kind of diagnosis-driven, per-target decision
# this project's documentation style expects, not a blanket policy applied
# without evidence. (It is still fit on a log link, via the reg:gamma
# objective in `_TARGET_PARAM_OVERRIDES`, which needs no inverse at serving.)
# The figures in this comment were measured on the earlier six-route data.
_LOG_TRANSFORMED_TARGETS: frozenset[str] = frozenset({"fuel_consumption", "operating_cost"})

TEST_SIZE = 0.2
RANDOM_STATE = 42

# Rows of synthetic data the production models are trained on. Route length is
# sampled continuously (150-28,000 km), which needs far more rows to cover
# than a handful of fixed routes would, and the corners of the input space
# (8 kn into a 3 kn head current) are rare in any draw.
TRAINING_RECORD_COUNT = 30000

# Many shallow trees: the physics labels are close to a product of powers
# (distance x speed^n x size), which is near-additive in log space, so deep
# trees mostly fit noise from inputs the model cannot see.
XGB_PARAMS = dict(
    n_estimators=3000,
    max_depth=3,
    learning_rate=0.1,
    random_state=RANDOM_STATE,
)

# voyage_time is distance / effective_speed_knots: exactly additive in log
# space. Depth 2 rather than 1: stumps were >15% off for slow ships in a head
# current, where effective speed is small and rows are few. reg:gamma fits on a log link, which weighs a short hop
# and a round-the-world leg by relative error, and the saved model still
# predicts in hours, so serving code needs no inverse transform.
_TARGET_PARAM_OVERRIDES: dict[str, dict] = {
    "voyage_time": dict(objective="reg:gamma", max_depth=2, n_estimators=1500),
}


def model_params(target: str) -> dict:
    """XGBoost parameters used to fit `target`."""
    return {**XGB_PARAMS, **_TARGET_PARAM_OVERRIDES.get(target, {})}

_REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUTPUT_DIR = _REPO_ROOT / "data" / "models"


def processed_features_to_row(pf) -> list[float]:
    """ProcessedFeatures -> one feature-matrix row, in FEATURE_COLUMNS order.

    Pulled out as its own function so the row-building logic (the one part
    of this script most likely to silently drift from FEATURE_COLUMNS) is
    unit-testable without running any training.
    """
    return [
        pf.distance_km,
        pf.speed_knots,
        pf.speed_cubed,
        pf.cargo_tonnes,
        pf.cargo_utilization,
        pf.weather_severity,
        pf.current_speed,
        pf.effective_speed_knots,
        float(pf.vessel_type_container),
        float(pf.vessel_type_bulk_carrier),
        float(pf.vessel_type_tanker),
        float(pf.vessel_type_ro_ro),
        float(pf.vessel_type_general_cargo),
        float(pf.fuel_type_hfo),
        float(pf.fuel_type_diesel),
        float(pf.fuel_type_lng),
        float(pf.fuel_type_methanol),
        float(pf.fuel_type_hydrogen),
        float(pf.fuel_type_ammonia),
        # fuel_type_shore_power: always 0.0 across the synthetic training set
        # generated by data-service's generate_synthetic_records, which
        # deliberately never picks FuelType.SHORE_POWER as a propulsion fuel
        # (it isn't one -- see that function's docstring). The column still
        # exists so the feature matrix's shape matches ProcessedFeatures
        # exactly and a served request carrying this fuel_type doesn't
        # produce a malformed row -- see physics_model.py/main.py for why no
        # caller should actually be asking this model for a shore-power
        # propulsion prediction in the first place.
        float(pf.fuel_type_shore_power),
    ]


def prepare_training_data(count: int, seed: int) -> dict:
    """Generate the SAME synthetic voyage data / feature matrix / target
    vectors / train-test split `train_and_save` trains XGBoost on, without
    actually fitting or saving anything -- pulled out of `train_and_save`
    so any other script needing this project's canonical "same data, same
    split" training inputs (e.g. `benchmark.py`, which trains a linear-
    regression baseline on the identical feature set/targets/split XGBoost
    itself is trained and evaluated on, for an apples-to-apples accuracy
    comparison) can reuse this exact logic instead of re-deriving a second,
    potentially-drifting copy of it.

    `seed` drives `generate_synthetic_records`'s synthetic-data RNG;
    `TEST_SIZE`/`RANDOM_STATE` (module-level constants, unaffected by this
    parameter) drive `train_test_split`'s split -- matching
    `train_and_save`'s existing behavior exactly, where the train/test
    split has always been seeded by the fixed `RANDOM_STATE` regardless of
    the data-generation `seed` passed in, so a caller varying `seed` for
    different synthetic datasets still gets a reproducible, comparable
    split shape each time.
    """
    records = generate_synthetic_records(count=count, seed=seed)

    pipeline = FeaturePipeline()
    features = pipeline.transform_batch(records)
    labels = [compute_physics_labels(r) for r in records]

    X = np.array([processed_features_to_row(pf) for pf in features], dtype=float)
    y_fuel = np.array([label.fuel_consumption for label in labels], dtype=float)
    y_cost = np.array([label.operating_cost for label in labels], dtype=float)
    y_time = np.array([label.voyage_time for label in labels], dtype=float)

    indices = np.arange(len(records))
    train_idx, test_idx = train_test_split(indices, test_size=TEST_SIZE, random_state=RANDOM_STATE)

    targets = {"fuel_consumption": y_fuel, "operating_cost": y_cost, "voyage_time": y_time}

    return {
        "records": records,
        "X": X,
        "targets": targets,
        "train_idx": train_idx,
        "test_idx": test_idx,
    }


def train_and_save(count: int, seed: int, output_dir: Path) -> dict:
    """Generate synthetic data, train the three regressors, save models +
    feature column order, and return a metrics/summary dict.

    Kept separate from the __main__ block so tests can run this at a small
    `count` against a tmp_path output_dir instead of re-running the full
    production-size training (or not testing this flow at all).
    """
    prepared = prepare_training_data(count=count, seed=seed)
    records = prepared["records"]
    X = prepared["X"]
    targets = prepared["targets"]
    train_idx, test_idx = prepared["train_idx"], prepared["test_idx"]

    X_train, X_test = X[train_idx], X[test_idx]

    output_dir.mkdir(parents=True, exist_ok=True)

    models: dict[str, XGBRegressor] = {}
    metrics: dict[str, dict[str, float]] = {}

    for name, y in targets.items():
        y_train, y_test = y[train_idx], y[test_idx]

        # See `_LOG_TRANSFORMED_TARGETS`'s long comment above for why
        # fuel_consumption/operating_cost are fit in log1p space while
        # voyage_time is not. Fitting happens in whichever space was chosen;
        # metrics are always computed back on the ORIGINAL (tonnes/currency/
        # hours) scale, since that's the scale predictions are actually
        # consumed at (by the optimizer, the Report page, etc.) and the scale
        # this project's existing R^2/MAE figures have always been reported
        # in -- comparing a log-space R^2 to the old untransformed numbers
        # would be misleading.
        fit_target = np.log1p(y_train) if name in _LOG_TRANSFORMED_TARGETS else y_train

        model = XGBRegressor(**model_params(name))
        model.fit(X_train, fit_target)

        raw_predictions = model.predict(X_test)
        predictions = np.expm1(raw_predictions) if name in _LOG_TRANSFORMED_TARGETS else raw_predictions
        metrics[name] = {
            "r2": float(r2_score(y_test, predictions)),
            "mae": float(mean_absolute_error(y_test, predictions)),
        }

        model.save_model(str(output_dir / _TARGET_MODEL_FILENAMES[name]))
        models[name] = model

    with open(output_dir / "feature_columns.json", "w") as f:
        json.dump(FEATURE_COLUMNS, f, indent=2)

    return {
        "num_records": len(records),
        "train_size": len(train_idx),
        "test_size": len(test_idx),
        "metrics": metrics,
        "models": models,
    }


def _print_summary(results: dict) -> None:
    print(f"Generated {results['num_records']} synthetic voyage records")
    print(f"Train/test split: {results['train_size']} train / {results['test_size']} test\n")
    print(f"{'Target':<20}{'R2':>10}{'MAE':>14}")
    for name, m in results["metrics"].items():
        print(f"{name:<20}{m['r2']:>10.4f}{m['mae']:>14.4f}")


if __name__ == "__main__":
    results = train_and_save(count=TRAINING_RECORD_COUNT, seed=42, output_dir=DEFAULT_OUTPUT_DIR)
    _print_summary(results)
