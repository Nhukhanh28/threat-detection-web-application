# COS30049 Innovation Project

Threat-detection project with a FastAPI backend and a React/Vite frontend. The backend classifies email, SMS, Android, and Windows PE inputs and stores prediction history in SQLite.

## Run with Docker Desktop (Windows)

Docker is the simplest way to run both the frontend and backend without installing Python or Node.js on your machine.

### First-time setup

1. Install and open Docker Desktop. Wait until it reports that the Docker Engine is running.
2. Clone this repository and open PowerShell in the repository root (the folder containing `compose.yaml`):

   ```powershell
   git clone https://github.com/COS30049-InnovationProjectHCMC/cos30049-2-sept2026-asm2-group-4.git
   Set-Location cos30049-2-sept2026-asm2-group-4
   ```

3. Download the model files stored with Git LFS:

   ```powershell
   git lfs install
   git lfs pull
   ```

4. Build the images and start both services:

   ```powershell
   docker compose up --build -d
   ```

   The first build can take several minutes because Docker downloads base images, installs dependencies, and copies the ML models.

5. Check that both containers are running:

   ```powershell
   docker compose ps
   ```

   Open the frontend at <http://localhost:5173>. The backend health endpoint is <http://localhost:8000/api/health>, and its interactive API documentation is at <http://localhost:8000/docs>. The backend may need extra time on first startup to load the models.

### Start and stop later

After the initial build, start the existing services with:

```powershell
docker compose up -d
```

If the services were stopped with `docker compose stop`, restart them with:

```powershell
docker compose start
```

Stop and remove the containers with:

```powershell
docker compose down
```

The `scan-data` Docker volume preserves the SQLite scan history when containers are stopped or removed. Do not use `docker compose down -v` unless you intend to delete that history.

### Troubleshooting

- **Port 5173 is already in use:** stop the application using that port, or change the frontend port mapping in `compose.yaml` (for example, from `"5173:5173"` to `"5174:5173"`). If you change the port, also add the new frontend origin (for example, `http://localhost:5174`) to the backend's `ALLOWED_ORIGINS` value in `compose.yaml`. Recreate the services with `docker compose up -d`.
- **Frontend reports that upstream `backend` cannot be found:** start both services from the repository root with `docker compose up -d`; the frontend proxy expects the backend service on the Compose network.
- **A service exits or the page/API does not respond:** inspect its logs with `docker compose logs frontend` or `docker compose logs backend`. Use `docker compose ps` to check service status.

## Run without Docker

The following local setup requires Python and Node.js. The Vite proxy defaults to `http://localhost:8000`, so start the backend and frontend directly from VS Code using the steps below. Do not run these local servers at the same time as Docker services using the same ports.

## Prerequisites

- Windows 10/11 with PowerShell
- Git with Git LFS enabled (the large DistilBERT model weights are stored with LFS)
- Python 3.12
- Node.js 20 or newer and npm

After cloning, make sure model files are present:

```powershell
git lfs install
git lfs pull
```

## Start the backend

From the repository root, create and activate a dedicated environment, install dependencies, and verify the setup:

```powershell
py -3.12 -m venv .venv-backend
.\.venv-backend\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r backend\requirements.txt -r backend\requirements-test.txt
python backend\scripts\check_setup.py
Set-Location backend
python -m uvicorn app.main:app --reload
```

Keep that terminal open. The API is at <http://127.0.0.1:8000>; interactive documentation is at <http://127.0.0.1:8000/docs>. Stop the server with `Ctrl+C`.

If PowerShell blocks environment activation, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned` in that terminal and activate again.

See [backend/README.md](backend/README.md) for API usage, tests, configuration, model requirements, and troubleshooting.

## Start the frontend

Open a second terminal at the repository root:

```powershell
cd frontend
npm ci
npm run dev
```

Use the local URL printed by Vite (normally <http://localhost:5173>). The API's default CORS origin allows this URL.

## Project layout

- `backend/app/` ? FastAPI routes, validation, model inference, and history persistence
- `backend/models/` ? model artifacts used by the API
- `backend/data/` ? source and processed datasets used by the notebooks
- `backend/tests/` ? backend API and validation tests
- `frontend/` ? React/Vite web application
- `notebooks/` ? data processing and model development
- `docs/` ? project reports and meeting documents

Do not commit local databases, virtual environments, caches, or credentials. Model weights use Git LFS; dataset/model artifacts are retained because the API and notebooks depend on them.
