# COS30049 Innovation Project

Threat-detection project with a FastAPI backend and a React/Vite frontend. The backend classifies email, SMS, Android, and Windows PE inputs and stores prediction history in SQLite.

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

- `backend/app/` — FastAPI routes, validation, model inference, and history persistence
- `backend/models/` — model artifacts used by the API
- `backend/data/` — source and processed datasets used by the notebooks
- `backend/tests/` — backend API and validation tests
- `frontend/` — React/Vite web application
- `notebooks/` — data processing and model development
- `docs/` — project reports and meeting documents

Do not commit local databases, virtual environments, caches, or credentials. Model weights use Git LFS; dataset/model artifacts are retained because the API and notebooks depend on them.
