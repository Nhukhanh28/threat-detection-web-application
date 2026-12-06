# COS30049 Innovation Project

A web-based threat-detection demo for phishing emails, spam SMS messages, Android malware feature data, and Windows PE files. The React frontend talks to a FastAPI backend, which runs the available machine-learning models and stores scan summaries in SQLite.

> **Demo, not security software:** Predictions can be wrong. Treat results as signals for human review, not proof that a message or file is safe. The demo has no user authentication and is not intended for production or sensitive data.

## Get started with Docker (recommended)

Docker runs the frontend and backend together, so you do not need to install Python or Node.js.

### You will need

- Windows 10/11 with Docker Desktop installed and running (Docker Engine started)
- Git for Windows with Git LFS installed
- An internet connection for the first model download and image build

### 1. Clone the repository and download the models

Open PowerShell and run:

```powershell
git clone https://github.com/COS30049-InnovationProjectHCMC/cos30049-2-sept2026-asm2-group-4.git
Set-Location .\cos30049-2-sept2026-asm2-group-4
git lfs install
git lfs pull
```

Run the Docker commands from this repository folder (the one containing `compose.yaml`). The LFS download matters: without the actual model weights, the API can start but some or all predictions will be unavailable.

### 2. Build and start the app

```powershell
docker compose up --build -d
docker compose ps
```

   Open the frontend at <http://localhost:5173>. The backend health endpoint is <http://localhost:8000/api/health>, and its interactive API documentation is at <http://localhost:8000/docs>. The backend may need extra time on first startup to load the models.

### Start and stop later

After the initial build, start the existing services with:

```powershell
docker compose logs -f backend
```

Press `Ctrl+C` to stop following the log; this does **not** stop the containers.

### 3. Open and check the app

- **Web app:** <http://localhost:5173>
- **API health and loaded-model status:** <http://localhost:8000/api/health>
- **Interactive API docs:** <http://localhost:8000/docs>

The health endpoint reports the API/database status and the models that actually loaded. A running API does not necessarily mean every model is available. If a model is missing, check the `loaded` field and the backend logs; confirm that `git lfs pull` completed successfully.

### Use the app

1. Open **New Scan** and choose Email, SMS, or File.
2. Enter the email or SMS content, or select a supported file.
3. Review the result, risk/trust scores, model signals, and recommended action. Low-confidence results are flagged for human review.
4. Use **Dashboard** and **Historical Reports** to view scan summaries. Scan summaries are kept for 24 hours.

File uploads are limited to 25 MB. Windows `.exe` files are inspected statically; the app does not execute them. CSV or JSON files must contain Android or PE model features. Android APK files are **not** supported. The repository includes `sample_android.csv` and `sample_pe.csv` feature-file examples. The API also supports batch file scans; see [backend/README.md](backend/README.md) for accepted formats and API details.

### Docker commands you will use

Run these from the repository root:

```powershell
docker compose up -d              # Start already-built containers
docker compose stop               # Stop containers without removing them
docker compose start              # Start stopped containers
docker compose down               # Remove containers and network
docker compose up --build -d      # Rebuild images, then start
docker compose logs -f            # Follow logs from all services
docker compose logs -f backend    # Follow backend logs only
docker compose ps                 # Show service status
```

Scan history is stored in the `scan-data` Docker volume and survives `docker compose down`. **Do not run `docker compose down -v` unless you intend to permanently delete that history.**

### Docker troubleshooting

- **Port 5173 is already in use:** stop the application using that port, or change the frontend port mapping in `compose.yaml` (for example, from `"5173:5173"` to `"5174:5173"`). If you change the port, also add the new frontend origin (for example, `http://localhost:5174`) to the backend's `ALLOWED_ORIGINS` value in `compose.yaml`. Recreate the services with `docker compose up -d`.
- **Frontend reports that upstream `backend` cannot be found:** start both services from the repository root with `docker compose up -d`; the frontend proxy expects the backend service on the Compose network.
- **A service exits or the page/API does not respond:** inspect its logs with `docker compose logs frontend` or `docker compose logs backend`. Use `docker compose ps` to check service status.

## Run without Docker

The following local setup requires Python and Node.js.

## Prerequisites

- Windows 10/11 with PowerShell
- Git with Git LFS enabled (the large DistilBERT model weights are stored with LFS)
- Python 3.12
- Node.js 22 and npm

### Start the backend

From the repository root, create a Python environment, install dependencies, and check that the required model files are present:

```powershell
py -3.12 -m venv .venv-backend
.\.venv-backend\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r backend\requirements.txt -r backend\requirements-test.txt
python backend\scripts\check_setup.py
Set-Location .\backend
python -m uvicorn app.main:app --reload
```

Keep this terminal open. The API is at <http://127.0.0.1:8000>; its interactive docs are at <http://127.0.0.1:8000/docs>. Stop it with `Ctrl+C`.

If PowerShell prevents environment activation, run this in the same terminal and activate again:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned
```

### Start the frontend

Open a **second** PowerShell terminal at the repository root. Set the API URL before starting Vite; without this, its default proxy target (`backend`) only works inside Docker.

```powershell
Set-Location .\frontend
npm ci
$env:VITE_API_URL = "http://127.0.0.1:8000"
npm run dev
```

Open the local URL printed by Vite (normally <http://localhost:5173>). Keep both terminals running. Stop the frontend with `Ctrl+C`. If the backend is on a different port, update `VITE_API_URL` to match.

## Tests and checks

From the repository root, with the backend environment activated:

```powershell
python -m pytest backend\tests
```

For frontend checks, from the `frontend` folder:

```powershell
npm run lint
npm run build
```

For browser-level dashboard chart and responsive-layout checks, install Playwright's Chromium once, then run from `frontend`:

```powershell
npm ci
npx playwright install chromium
npm run test:e2e
```

The Playwright tests start their own Vite server and mock the dashboard API, so no backend or model files are required.

## Project structure

- `backend/app/` — FastAPI routes, validation, model inference, and scan-history persistence
- `backend/models/` — model artifacts; large `.safetensors` and `.bin` files are fetched with Git LFS
- `backend/tests/` — API, model-service, validation, history, and scoring tests
- `backend/data/` — datasets used in model development
- `frontend/` — React/Vite web application
- `notebooks/` — model and data-processing notebooks
- `docs/` — project reports and meeting documents
- `compose.yaml` — local Docker Compose services and persistent scan-data volume

For detailed API endpoints, request formats, model behavior, configuration, and backend development notes, see [backend/README.md](backend/README.md).
