# Q-Fleet

Q-Fleet is decision support for cargo voyages. For a given voyage it compares combinations of vessel, route, speed and fuel, and estimates fuel use, operating cost, voyage time and lifecycle greenhouse gas (GHG) emissions for each. The results are options to weigh against each other, not one guaranteed answer.

The estimates come from models trained on synthetic data and have not been validated against real ships. Do not use them for navigation, commercial or regulatory decisions.

## Screens

| Screen | Path | Contents |
|---|---|---|
| Home | `/` | Links to planning and to the method, and recent runs |
| Plan | `/plan` | Ports (from lists or a 3D globe), route, cargo, vessel, speed, allowed fuels, delivery deadline, weather; map and route weather |
| Results | `/results` | A recommended option, option cards and detail, trade-off chart, table of all options |
| Report | `/report` | Printable summary of a run, with an algorithm benchmark run on request |
| History | `/history` | The last 20 runs, stored in the browser's `localStorage` |
| Method | `/method` | How the figures are produced, and their limits |

## Architecture

```mermaid
flowchart LR
    W[Website<br/>React, Vite] -->|HTTP| G[gateway]
    G --> D[data-service]
    G --> P[prediction-service]
    G --> E[emissions-service]
    G --> O[optimization-service]
    O -->|HTTP: routes, weather| D
    O <-->|RPC| R[(RabbitMQ)]
    R <--> P
    R <--> E
    D -->|HTTP| M[Open-Meteo]
```

| Service | Host port | Role |
|---|---|---|
| `gateway` | 8090 (8080 in the container) | The API the website calls; proxies to the other services |
| `data-service` | 8000 | Port catalog, sea routes (`searoute`), weather, feature engineering |
| `prediction-service` | 8001 | XGBoost fuel, cost and voyage time models |
| `emissions-service` | 8002 | Lifecycle GHG per fuel |
| `optimization-service` | 8003 | QPSO search, NSGA-II ranking, algorithm benchmark |
| `rabbitmq` | 5672, 15672 | Message broker; management UI at `http://localhost:15672` (`guest` / `guest`) |

Each Python service serves interactive API docs at `/docs` on its port. The website runs outside Docker.

## How the optimizer works

1. QPSO (quantum-behaved particle swarm optimization, which runs on ordinary computers) searches four dimensions: vessel, route, speed (8 to 24 knots) and fuel. User constraints pin or narrow them, and vessels too small for the cargo are excluded.
2. Each candidate gets a fuel, cost and time prediction and an emissions figure, both over RabbitMQ RPC.
3. A fixed weighted sum of the goals steers the swarm. It does not decide the final result.
4. NSGA-II non-dominated sorting is applied to every candidate evaluated in the run, and the Pareto front is returned.

The six goals are:

| Minimize | Maximize |
|---|---|
| Fuel consumption (tonnes) | Reliability |
| Operating cost | Cargo satisfaction |
| Lifecycle GHG (tonnes CO2e) | Fleet utilization |

Reliability, cargo satisfaction and fleet utilization are simple formulas written for this project, not measured probabilities. The fleet is ten example vessels, two of each type: container, bulk carrier, tanker, ro-ro and general cargo. The fuels searched are HFO, diesel, LNG, methanol, hydrogen and ammonia.

The benchmark compares QPSO with NSGA-II, classical PSO with NSGA-II, and classical PSO with a weighted sum. It scores candidates with the training formula in-process rather than with the trained models.

## Models and data

- **Models.** Three XGBoost regressors: fuel consumption, operating cost and voyage time.
- **Training data is synthetic.** `train.py` generates 30,000 voyages and labels each with a simplified physics formula (`services/prediction-service/app/physics_model.py`). No data from real voyages is involved. The scores printed after training measure how closely the models reproduce that formula, not how a real ship behaves.
- **Vessel sizes.** Cargo tonnage ranges are built in. They can instead be derived from the Kaggle Global Cargo Ships dataset, which is not included; see [`services/data-service/README.md`](services/data-service/README.md).
- **Prices.** Fuel prices and the 800 USD per hour operating rate are assumptions, not market quotes. Port and canal fees are left out.
- **Emissions.** Fuel mass times per-fuel factors covering combustion and upstream production. Ammonia and hydrogen are assumed to be made from fossil gas.
- **Routes.** Distances come from the `searoute` shipping-lane network. They are not navigational-grade.
- **Weather.** With both origin and destination set, current wind, wave and temperature readings from Open-Meteo are used. Ocean current is a fixed 0.5 knots. Otherwise assumed values are used. Values you enter override both.

## Prerequisites

| Tool | Needed for |
|---|---|
| Git | Cloning the repository |
| Docker with Docker Compose | Training the models and running the services |
| Node.js 20.19 or later in the 20 line, or 22.12 or later | Website |
| Python 3.12 | Running tests outside Docker (optional) |

An internet connection is needed to build the images, for live weather and for the globe textures.

## Running

The commands below work in PowerShell.

### 1. Clone

```powershell
git clone https://github.com/Parv-30/Fleet-Optimization.git
cd Fleet-Optimization
```

### 2. Train the models

Trained model files are not committed (`data/models/` is ignored by Git), and the Docker build does not train them. A fresh clone must train them once, before the services are started. From the repository root:

```powershell
docker run --rm -v "${PWD}:/repo" -w /repo/services/prediction-service python:3.12-slim sh -c "pip install -r requirements.txt && python train.py"
```

This takes several minutes and writes these files to `data/models/`:

- `fuel_consumption_model.json`
- `operating_cost_model.json`
- `voyage_time_model.json`
- `feature_columns.json`

Without them `prediction-service` exits at startup.

Train with the versions pinned in `services/prediction-service/requirements.txt`, as the command above does. A model trained with a different XGBoost version may not behave the same when served.

### 3. Start the services

```powershell
docker compose up --build
```

`http://localhost:8090/health` reports whether the gateway can reach each service. To stop, press Ctrl+C, then run `docker compose down`.

### 4. Start the website

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Tests

The tests need trained models (step 2). Each service is tested from its own directory. From the repository root:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python -m pip install -r services/data-service/requirements.txt -r services/prediction-service/requirements.txt -r services/emissions-service/requirements.txt -r services/optimization-service/requirements.txt -r services/gateway/requirements.txt

foreach ($s in "data-service", "prediction-service", "emissions-service", "optimization-service", "gateway") {
    Push-Location "services/$s"
    ..\..\.venv\Scripts\python -m pytest tests
    Pop-Location
}
```

Tests that need a running RabbitMQ or network access are skipped when it is not available.

Frontend build and lint:

```powershell
cd frontend
npm install
npm run build
npm run lint
```

## Configuration

`docker-compose.yml` already sets the values needed between containers.

| Variable | Used by | Default | Purpose |
|---|---|---|---|
| `DATA_SERVICE_URL` | gateway, prediction, optimization | `http://localhost:8000` | Address of `data-service` |
| `PREDICTION_SERVICE_URL` | gateway | `http://localhost:8001` | Address of `prediction-service` |
| `EMISSIONS_SERVICE_URL` | gateway | `http://localhost:8002` | Address of `emissions-service` |
| `OPTIMIZATION_SERVICE_URL` | gateway | `http://localhost:8003` | Address of `optimization-service` |
| `RABBITMQ_HOST` | prediction, emissions, optimization | `localhost` | Broker host |
| `FRONTEND_ORIGIN` | gateway | unset | One extra allowed CORS origin, besides `http://localhost:5173` and `http://localhost:3000` |
| `PROCESSED_RECORDS_PATH` | data | `data/processed/voyages.parquet` | File served by `GET /records` |
| `VITE_API_BASE_URL` | website | `http://localhost:8090` | Gateway address; set in `frontend/.env.local` (see `frontend/.env.example`) |

## Repository layout

```
services/
  common/                shared data schemas
  data-service/          ports, routing, weather, features, synthetic data
  prediction-service/    models, physics formula, train.py, benchmark.py
  emissions-service/     lifecycle GHG calculator
  optimization-service/  QPSO, NSGA-II, benchmark
  gateway/               API gateway
frontend/                website (React, TypeScript, Vite, Tailwind CSS)
data/
  models/                trained model files (not committed)
  raw/                   optional input datasets (not committed)
docker-compose.yml       RabbitMQ and the five services
```

## Known limitations

- **No authentication.** The gateway and the services accept any request, and RabbitMQ uses the default `guest` account. Compose publishes all of their ports on the host. Run it only on a trusted machine or network.
- **No validation against real ships.** See [Models and data](#models-and-data).
- **No frontend tests.** The website is checked only by the type-checked build and the linter.
- **Long runs can time out.** The gateway waits 120 seconds for an optimization and 300 seconds for a benchmark, then returns HTTP 502. The allowed maximum of 200 rounds of 100 candidates means 20,000 evaluations, so large settings may exceed the limit. The website defaults to 20 rounds of 15.
- **Large globe bundle.** The globe is a separate chunk of about 1.9 MB minified (about 540 kB gzipped), loaded with the Plan screen.
- **Globe textures are remote.** They are loaded from `unpkg.com`, so the globe is not fully available offline.
- **Simplified voyage model.** Any fuel can be paired with any vessel; engine compatibility, bunkering availability and shore power are not part of the search.
- **Weather is not a forecast for the voyage.** Current readings are averaged along the route, whenever the ship would reach each point.
- **The search is a sample.** A better option may exist outside the candidates evaluated.
