"""Accuracy benchmark: XGBoost (this service's actual production model)
vs. a linear regression baseline, on the IDENTICAL synthetic training
data, feature set, targets, and train/test split train.py itself uses.

SIH problem statement 26138 ("Quantum-Inspired Fuel Consumption Prediction
and Green Fleet Optimization") explicitly lists, as a deliverable,
benchmarking the project's approach against conventional methods "in
terms of accuracy, convergence speed, solution quality, and scalability."
This script is the "accuracy" half of that deliverable for the PREDICTION
side of the pipeline (the optimization side -- QPSO+NSGA-II vs. classical
PSO -- is benchmarked separately by
optimization-service/app/benchmark.py, whose own module docstring covers
convergence speed / solution quality / scalability for the optimizer).

--- Why linear regression as the conventional baseline -----------------

README.md's "ML model choice" section already states the project's own
rationale for choosing XGBoost over "plain regression" as part of its
benchmarking narrative: "fuel consumption is driven by nonlinear
interactions (speed^3 drag, cargo load x weather severity, vessel-type-
specific efficiency curves) that gradient-boosted trees capture natively."
Linear regression is the textbook "conventional" baseline this claim is
implicitly measured against -- a linear model can only ever fit a
first-order (planar) response surface over the feature space, so it
structurally CANNOT represent physics_model.py's genuinely cubic
speed_knots -> speed_cubed -> fuel/power relationship (see that module's
Admiralty-coefficient power law: power ~ displacement^(2/3) * speed^3) the
way a boosted-tree ensemble can via repeated axis-aligned splits
approximating the curve. This benchmark exists to verify that claim
empirically against this project's OWN data rather than leave it as an
unverified assertion in a README.

--- Same data, same split, same targets ---------------------------------

Reuses `train.prepare_training_data` (see that function's docstring) for
the exact synthetic voyage generation / FeaturePipeline feature matrix /
physics-labeled targets / train_test_split this project's own train.py
uses to fit its production XGBoost models -- this benchmark does not
regenerate or reshuffle any of that, since a fair accuracy comparison
requires both models see the identical rows in the identical roles
(train vs. test).

--- XGBoost: load the trained artifacts, or retrain fresh? ---------------

This script RETRAINS a fresh XGBoost model with the SAME `XGB_PARAMS` and
the SAME synthetic dataset/split `prepare_training_data` just produced,
rather than loading train.py's already-saved `data/models/*.json`
artifacts. This is the more consistent choice for a benchmark script
(vs. train.py's normal flow) for two reasons:

    1. The saved artifacts on disk may have been trained against a
       DIFFERENT `count`/`seed` than whatever this benchmark run asks
       for (train.py's own `if __name__ == "__main__":` block hardcodes
       count=5000, seed=42 -- a caller of THIS script with a different
       `count` for a faster/smaller benchmark run would otherwise be
       comparing a linear-regression model trained on N rows against an
       XGBoost model trained on a completely different M-row dataset,
       which is not a fair comparison at all).
    2. `xgb.Booster` (the serving-time inference API prediction-service's
       app/main.py loads) predicts from a raw feature vector and has no
       structural need to be re-fit here; `XGBRegressor.fit` (the
       training-time API, already what train.py itself uses) is what this
       benchmark calls, identically to train.py, so "the same XGBoost
       training procedure train.py runs" is exactly what is being
       compared -- not a separately-loaded, potentially-stale artifact.

This means this script's XGBoost numbers may differ slightly (typically
negligibly, since XGB_PARAMS pins `random_state`) from whatever is
currently saved in data/models/ if that directory was trained against a
different count/seed -- documented here rather than silently assumed
identical.

--- Metrics ---------------------------------------------------------

R^2 (variance explained -- higher is better, 1.0 is a perfect fit),
MAE (mean absolute error, in the target's own units -- lower is better),
and RMSE (root mean squared error, same units as MAE but penalizes large
errors more -- lower is better) are reported per target
(fuel_consumption, operating_cost, voyage_time) for BOTH models on the
SAME held-out test split, mirroring the scikit-learn metrics train.py
itself already imports and reports (r2_score, mean_absolute_error) plus
RMSE (not currently reported by train.py, added here since MAE alone can
mask a model that is usually close but occasionally very wrong -- RMSE's
squared-error term makes it more sensitive to exactly that failure mode,
which is relevant for a "how much do you trust this model's worst-case
mispredictions" comparison).

--- Honesty note on results -------------------------------------------

If XGBoost does NOT meaningfully outperform linear regression on this
project's own data, that would indicate either a bug in this benchmark
script or a genuine, surprising finding about physics_model.py's labels
being more linear than the project's own stated rationale assumes -- see
this script's __main__ block and tests/test_benchmark.py for how that
case is treated (investigated, not silently accepted) per explicit user
instruction not to paper over an unexpected result.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, r2_score
from xgboost import XGBRegressor

# Mirrors train.py's own sys.path setup (see that file's identical comment)
# so `from common.schemas import ...` / `from app... import ...` resolve
# when this script is run directly (`python benchmark.py`).
_SERVICES_DIR = Path(__file__).resolve().parent.parent
_THIS_SERVICE_DIR = Path(__file__).resolve().parent
for _path in (_SERVICES_DIR, _THIS_SERVICE_DIR):
    if str(_path) not in sys.path:
        sys.path.insert(0, str(_path))

from train import FEATURE_COLUMNS, XGB_PARAMS, prepare_training_data  # noqa: E402 (see sys.path setup above)

_REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUTPUT_PATH = _REPO_ROOT / "data" / "models" / "benchmark_results.json"

# Default synthetic-dataset size for a benchmark run. Deliberately smaller
# than train.py's production 5000-record default -- this script's purpose
# is a same-conditions MODEL COMPARISON (does XGBoost's nonlinearity
# advantage show up on this project's data), not producing a
# production-quality model, so a smaller default keeps the benchmark fast
# while still being large enough (multiple hundreds of test rows once
# TEST_SIZE=0.2 is applied) for R^2/MAE/RMSE to be statistically
# meaningful rather than noise-dominated. A caller wanting the exact
# production-scale comparison can pass count=5000 explicitly.
DEFAULT_BENCHMARK_RECORD_COUNT = 2000
DEFAULT_BENCHMARK_SEED = 42

# CAVEAT, discovered while writing this benchmark's tests (see
# tests/test_benchmark.py's `_ACCURACY_CHECK_COUNT` comment for the full
# investigation): at a small enough `count` (e.g. 150 records, 120 after
# the 80/20 train split), XGB_PARAMS' 200-tree ensemble genuinely
# OVERFITS and can score WORSE than linear regression -- this is a real
# small-sample effect, not a benchmark bug, and callers passing a small
# `count` (e.g. for a fast smoke-test run) should expect noisier, less
# representative results than DEFAULT_BENCHMARK_RECORD_COUNT produces. A
# sweep at seed=7 found XGBoost consistently and clearly ahead from
# roughly count=300 upward; DEFAULT_BENCHMARK_RECORD_COUNT=2000 sits well
# above that threshold.


def _rmse(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    """Root mean squared error -- not already imported by train.py
    (which only reports R^2/MAE), added here since it is more sensitive
    to large individual mispredictions than MAE (see module docstring's
    Metrics section for why that distinction matters for this
    comparison)."""
    return float(np.sqrt(np.mean((y_true - y_pred) ** 2)))


def _regression_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    return {
        "r2": float(r2_score(y_true, y_pred)),
        "mae": float(mean_absolute_error(y_true, y_pred)),
        "rmse": _rmse(y_true, y_pred),
    }


def run_benchmark(count: int = DEFAULT_BENCHMARK_RECORD_COUNT, seed: int = DEFAULT_BENCHMARK_SEED) -> dict:
    """Train + evaluate both XGBoost and linear regression on the
    IDENTICAL synthetic dataset/feature matrix/train-test split (see
    `train.prepare_training_data`), for all three targets
    (fuel_consumption, operating_cost, voyage_time), and return a
    structured results dict:

        {
            "num_records": int,
            "train_size": int,
            "test_size": int,
            "targets": {
                "<target_name>": {
                    "xgboost": {"r2": ..., "mae": ..., "rmse": ...},
                    "linear_regression": {"r2": ..., "mae": ..., "rmse": ...},
                },
                ...
            },
        }

    Both models are trained fresh, on the same X_train/y_train for each
    target, and evaluated on the same X_test/y_test -- see module
    docstring's "XGBoost: load the trained artifacts, or retrain fresh?"
    section for why retraining (rather than loading data/models/*.json)
    is the correct choice for a same-conditions comparison script.
    """
    prepared = prepare_training_data(count=count, seed=seed)
    X = prepared["X"]
    targets = prepared["targets"]
    train_idx, test_idx = prepared["train_idx"], prepared["test_idx"]

    X_train, X_test = X[train_idx], X[test_idx]

    results: dict[str, dict] = {}
    for target_name, y in targets.items():
        y_train, y_test = y[train_idx], y[test_idx]

        xgb_model = XGBRegressor(**XGB_PARAMS)
        xgb_model.fit(X_train, y_train)
        xgb_predictions = xgb_model.predict(X_test)

        linear_model = LinearRegression()
        linear_model.fit(X_train, y_train)
        linear_predictions = linear_model.predict(X_test)

        results[target_name] = {
            "xgboost": _regression_metrics(y_test, xgb_predictions),
            "linear_regression": _regression_metrics(y_test, linear_predictions),
        }

    return {
        "num_records": len(prepared["records"]),
        "train_size": len(train_idx),
        "test_size": len(test_idx),
        "feature_columns": FEATURE_COLUMNS,
        "targets": results,
    }


def _print_comparison_table(results: dict) -> None:
    print(f"Benchmark dataset: {results['num_records']} synthetic voyage records "
          f"({results['train_size']} train / {results['test_size']} test)\n")
    header = f"{'Target':<20}{'Model':<20}{'R2':>10}{'MAE':>14}{'RMSE':>14}"
    print(header)
    print("-" * len(header))
    for target_name, models in results["targets"].items():
        for model_name, key in (("XGBoost", "xgboost"), ("Linear Regression", "linear_regression")):
            m = models[key]
            print(f"{target_name:<20}{model_name:<20}{m['r2']:>10.4f}{m['mae']:>14.4f}{m['rmse']:>14.4f}")
        print()


def _write_results(results: dict, output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w") as f:
        json.dump(results, f, indent=2)


if __name__ == "__main__":
    benchmark_results = run_benchmark(count=DEFAULT_BENCHMARK_RECORD_COUNT, seed=DEFAULT_BENCHMARK_SEED)
    _print_comparison_table(benchmark_results)
    _write_results(benchmark_results, DEFAULT_OUTPUT_PATH)
    print(f"Results written to {DEFAULT_OUTPUT_PATH}")

    # Per explicit user instruction: XGBoost NOT meaningfully outperforming
    # linear regression on fuel_consumption (the target most directly
    # driven by physics_model.py's cubic speed_knots -> speed_cubed
    # relationship -- see module docstring) is treated as a real signal to
    # investigate, not silently accepted. This is a loud, visible warning
    # printed to stdout (not a silent pass/fail exit code change, since
    # this script's normal use is a human reading its printed table), so a
    # human running `python benchmark.py` sees it directly.
    fuel_r2_gap = (
        benchmark_results["targets"]["fuel_consumption"]["xgboost"]["r2"]
        - benchmark_results["targets"]["fuel_consumption"]["linear_regression"]["r2"]
    )
    if fuel_r2_gap < 0.02:
        print(
            "\nWARNING: XGBoost's R^2 advantage over linear regression on "
            "fuel_consumption is smaller than expected given physics_model.py's "
            "documented cubic speed relationship (Admiralty coefficient law: "
            "power ~ displacement^(2/3) * speed^3). This does not necessarily "
            "mean the benchmark is broken, but it is worth investigating rather "
            "than assuming everything is fine -- see benchmark.py's module "
            "docstring's honesty note."
        )
