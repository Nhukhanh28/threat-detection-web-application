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

The first build downloads dependencies and may take a while. Model loading also takes time on first startup. Follow the backend startup log until loading has finished:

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

- **Docker commands cannot connect:** open Docker Desktop and wait for the Engine to start, then retry.
- **The page does not load or a port is already in use:** check `docker compose ps`. The frontend uses port `5173` and the API uses port `8000`. Stop the conflicting application, or change the left-hand host port in `compose.yaml` (for example, change `"5173:5173"` to `"5174:5173"` and open <http://localhost:5174>). Recreate the service with `docker compose up -d`.
- **Predictions fail or a model is unavailable:** confirm `git lfs pull` completed, then inspect `docker compose logs backend` and <http://localhost:8000/api/health>.
- **A service exited:** inspect `docker compose ps` and `docker compose logs backend` or `docker compose logs frontend`. After correcting the issue, run `docker compose up -d`.
- **The frontend cannot reach the API:** start both services using `docker compose up -d` from the repository root. In Docker, the frontend reaches the backend through the Compose network.
- **You changed dependencies or Docker configuration:** rebuild with `docker compose up --build -d`.

## Run without Docker (optional)

This mode is useful for development. It requires Python and Node.js installed on your computer. The commands below are for Windows PowerShell.

### Prerequisites

- Git and Git LFS; use `git lfs pull` from the repository root to fetch model weights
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
