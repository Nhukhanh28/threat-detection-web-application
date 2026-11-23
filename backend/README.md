# Backend API

FastAPI service for email, SMS, Android, and Windows PE threat predictions. It validates requests, runs the configured model ensembles, and stores prediction summaries in a SQLAlchemy-backed history database.

## Requirements

- Python 3.12 or newer for a fresh environment. Several versions pinned in `requirements.txt` require Python 3.12+.
- The model artifacts under `backend/models/` for the prediction channels you want to use.
- PowerShell on Windows for the commands below.

If the backend is already running in your existing environment, you can install only the test dependencies as described in [Testing](#testing). Do not install the full `requirements.txt` into the repository's existing Python 3.11 environment; some pinned ML package versions are not available for it.

## Install

Run these commands from the repository root to create a fresh Python 3.12 environment:

```powershell
py -3.12 -m venv .venv-backend
.\.venv-backend\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r backend\requirements.txt -r backend\requirements-test.txt
Set-Location backend
```

If PowerShell blocks activation, allow scripts for the current terminal process, then activate:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned
.\.venv-backend\Scripts\Activate.ps1
```

If your terminal prompt already ends in `\backend>`, you are already in the backend directory; do not run `cd backend` again.

## Run the API

From the `backend` directory, start the development server:

```powershell
python -m uvicorn app.main:app --reload
```

The server listens at `http://127.0.0.1:8000`. Keep the terminal open while using the API. Stop the server with `Ctrl+C`.

## Interactive API documentation

With the server running, open:

- **Swagger UI:** [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
- **ReDoc:** [http://127.0.0.1:8000/redoc](http://127.0.0.1:8000/redoc)
- **OpenAPI JSON:** [http://127.0.0.1:8000/openapi.json](http://127.0.0.1:8000/openapi.json)

In Swagger UI, expand an endpoint, select **Try it out**, enter the JSON request body, then select **Execute**. The response status and JSON appear below the request. The API docs describe request and response schemas directly from the FastAPI/Pydantic models.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | API status, configured ensembles, and model members that loaded |
| `POST` | `/api/predict/email` | Classify an email |
| `POST` | `/api/predict/sms` | Classify an SMS |
| `POST` | `/api/predict/android` | Classify Android malware features |
| `POST` | `/api/predict/pe` | Classify Windows PE features |
| `GET` | `/api/features/{channel}` | List loaded feature names for `android` or `pe` |
| `GET` | `/api/history` | List recent prediction records |
| `GET` | `/api/history/stats` | Count history records by channel and label |
| `DELETE` | `/api/history/{scan_id}` | Delete one history record |

### Example request bodies

Email subject and body are optional individually, but at least one must contain non-whitespace text:

```json
{
  "subject": "Urgent account notice",
  "body": "Please review this message."
}
```

SMS text must contain non-whitespace text and be at most 10,000 characters:

```json
{
  "text": "Your package is waiting. Follow this link to reschedule."
}
```

Malware endpoints expect a non-empty `features` object whose keys are model feature names and whose values are finite, non-negative numbers. Missing known features are treated as zero. Use `GET /api/features/android` or `GET /api/features/pe` to obtain the feature names for the currently loaded model.

```json
{
  "features": {
    "feature_name_from_features_endpoint": 1
  }
}
```

The feature object is limited to 2,000 entries. Unknown names are returned in `unknown_features` when at least one submitted name is recognized; if none match the model, the request fails with `422`.

### Prediction response

Successful predictions include the stored history `id`, channel, label, confidence and threat scores, trust score, automated action, model votes, and class probabilities. Malware responses can also include a category and unknown feature names.

`trust_score` is on a 0–100 scale, with higher meaning safer. The confidence review threshold is configured in `app/config.py` (currently `0.85`); lower-confidence results can be flagged for human review.

The `action_status` is one of `AUTOMATED_PASS`, `AUTOMATED_BLOCK`, or `FLAGGED_FOR_HUMAN_REVIEW`. Treat model output as a detection result for review, not as a guarantee that a message or file is safe.

### History options

`GET /api/history` accepts:

- `channel`: optional filter: `email`, `sms`, `android`, or `pe`.
- `limit`: optional result count from 1 to 500; defaults to 50.

For example: `/api/history?channel=sms&limit=10`.

Deleting an unknown history ID returns `404`.

## Models and startup

On startup, the app creates any missing database tables and attempts to load the configured text and malware model artifacts. The configured ensemble weights and expected artifact paths are in `app/config.py`; loading is implemented in `app/services/`.

Model files are local artifacts under `models/`. If an artifact is missing or cannot load, that model member/channel may be unavailable; check the server startup logs and `GET /api/health` (`loaded`) to see which members are active. A healthy API process does not necessarily mean every prediction model loaded. The feature-name endpoint returns `503` if that channel's feature model is unavailable.

## Configuration and data

- **History database:** SQLite at `backend/scans.db` by default. Set `DATABASE_URL` before starting the server to use another SQLAlchemy database URL.
- **CORS:** `ALLOWED_ORIGINS` is a comma-separated environment variable; it defaults to `http://localhost:5173`.
- **Model paths, ensemble weights, and confidence threshold:** configured in `app/config.py`.
- **Input and response validation:** defined in `app/schemas.py`.

Keep local model artifacts and databases in their expected locations, and do not commit credentials or private data.

## Project layout

- `app/main.py`: creates the FastAPI app, registers routes and initializes the database/models.
- `app/routers/`: HTTP endpoints for predictions, malware features, and scan history.
- `app/schemas.py`: Pydantic request and response models.
- `app/services/`: text preprocessing, model loading, malware inference, and ensemble logic.
- `app/db.py` and `app/orm.py`: database engine, request sessions, and SQLAlchemy scan-history model.
- `models/`: local serialized model artifacts.
- `tests/`: API and schema tests.

## Testing

From the `backend` directory, install the test dependencies and run the test suite:

```powershell
python -m pip install -r requirements-test.txt
python -m pytest
```

The test files cover:

- `tests/test_schemas.py`: request-model validation and cleanup.
- `tests/test_api.py`: FastAPI request handling and prediction history persistence, using deterministic mocked inference.
- `tests/conftest.py`: an isolated in-memory SQLite database for each API test.
- `scripts/test_load_smoke.py`: loading and running saved model artifacts.

The API tests do not measure model accuracy. Evaluate accuracy separately with labeled examples and metrics such as precision, recall, and F1. Saved scikit-learn artifacts may emit a version-mismatch warning if they were trained with a different scikit-learn version; the smoke test passing does not prove prediction quality.

## Common issues

- **`cd backend` says the path does not exist:** check the prompt. If it already shows `...\backend>`, you are already in that directory.
- **`No module named pip`:** run `python -m ensurepip --upgrade`, then retry the appropriate install command.
- **No module named pytest:** run `python -m pip install -r requirements-test.txt` from `backend`.
- **Full dependency install rejects a package version:** confirm the selected Python version meets the package pins in `requirements.txt`; the current pins require Python 3.12+.
- **A prediction returns `503`:** check `/api/health` and the server logs for missing or unloadable model artifacts.
- **A request returns `422`:** compare the request body and feature names with the schema and examples in `/docs`.
- **A history deletion returns `404`:** confirm the scan ID exists; the API does not delete a record that is not found.
