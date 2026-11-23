# Backend

FastAPI service for email, SMS, Android, and Windows PE threat predictions. It validates requests, runs the configured model ensembles, and stores prediction history in a local SQLite database.

## First-time setup (Windows PowerShell)
`py -0p` lists the Python versions registered with the Windows launcher. Confirm Python 3.12 is listed before creating the environment. If it is missing, install Python 3.12, then open a **new** PowerShell window and run `py -0p` again. For example:

```powershell
winget install -e --id Python.Python.3.12
```

Run these commands from the **repository root**. Use Python 3.12 or newer; the saved model artifacts and pinned ML dependencies require it (`networkx==3.7` does not install on Python 3.11).

```powershell
git lfs install
git lfs pull
py -0p
py -3.12 -m venv .venv-backend
.\.venv-backend\Scripts\Activate.ps1
python --version
python -m pip install --upgrade pip
python -m pip install -r backend\requirements.txt -r backend\requirements-test.txt
python backend\scripts\check_setup.py
```

After activating `.venv-backend`, `python --version` must report Python 3.12 or newer before you install requirements. If creating or activating `.venv-backend` fails, stop and resolve that first; otherwise `python -m pip` may install packages into a different active environment. If PowerShell blocks activation, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned` in the same terminal, then activate again.

Git LFS is needed to download the large `.safetensors` and `.bin` model files. The setup check reports missing libraries or model files; do not start the API until it passes.

## Start and check the API

From the repository root:

```powershell
Set-Location backend
python -m uvicorn app.main:app --reload
```

Leave this terminal running. Open <http://127.0.0.1:8000/docs> for interactive API documentation, or check API and model status at <http://127.0.0.1:8000/api/health>. Stop the server with `Ctrl+C`. If port 8000 is occupied, add `--port 8001` and use that port in the URL.

Example SMS prediction (run in a second PowerShell terminal):

```powershell
Invoke-RestMethod `
  -Method Post `
  -Uri http://127.0.0.1:8000/api/predict/sms `
  -ContentType "application/json" `
  -Body '{"text":"Your package is waiting. Follow this link to reschedule."}'
```

## API endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | API status, configured ensembles, and loaded model members |
| `POST` | `/api/predict/email` | Classify an email |
| `POST` | `/api/predict/sms` | Classify an SMS |
| `POST` | `/api/predict/android` | Classify Android malware features |
| `POST` | `/api/predict/pe` | Classify Windows PE features |
| `GET` | `/api/features/{channel}` | List loaded feature names for `android` or `pe` |
| `GET` | `/api/history` | List recent prediction records |
| `GET` | `/api/history/stats` | Count history records by channel and label |
| `DELETE` | `/api/history/{scan_id}` | Delete one history record |

Use the feature endpoints to get the exact feature keys expected by the malware routes. A prediction response is a model result, not a guarantee that a message or file is safe.

## Run tests

Activate `.venv-backend`, then use the command that matches your current directory.
From the **repository root**:

```powershell
python -m pytest backend\tests
```

Or, from the **`backend` directory**:

```powershell
python -m pytest tests
```

The tests use an isolated in-memory SQLite database and mocked inference; they do not measure model accuracy.

## Configuration and local files

- `DATABASE_URL` changes the database URL. By default, the API creates `backend/scans.db` and its tables automatically.
- `ALLOWED_ORIGINS` is a comma-separated list; the default is `http://localhost:5173`.
- Model directories, ensemble weights, and confidence threshold are in `app/config.py`.
- Model files are loaded from `models/`. Check startup output and `/api/health` if a channel reports no loaded models.
- `data/` and `models/` contain artifacts used by the notebooks and application; keep them when cleaning or setting up the project.

The backend does not need the training datasets to serve predictions; the notebooks use them for data preparation and model work. Do not commit credentials, private data, virtual environments, Python caches, or personal prediction history.

## Troubleshooting

- **`py -3.12` not found:** install Python 3.12, then recreate the environment with the commands above.
- **Missing model files or a Git LFS pointer file:** run `git lfs install` and `git lfs pull` from the repository root.
- **A channel has no loaded models:** run `python scripts/check_setup.py` from the repository root, then inspect the API startup messages and `/api/health`.
- **A request returns `422`:** check its JSON body and feature names in `/docs`.
- **A prediction endpoint returns `503`:** check `/api/health`; the required model channel may not have loaded.
- **A history deletion returns `404`:** that scan ID does not exist.
