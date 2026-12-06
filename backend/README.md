# Backend API

FastAPI service for email, SMS, Android, and Windows PE threat predictions. It validates requests, runs the configured model ensembles, and stores prediction summaries in a SQLAlchemy-backed history database.

## Quick start

In VS Code, open **Terminal → New Terminal**. From the repository root, activate the Python 3.12 backend environment created in [Install](#install):

```powershell
.\.venv-backend\Scripts\Activate.ps1
Set-Location backend

# Start FastAPI with automatic reload when Python files are saved
python -m uvicorn app.main:app --reload
```

If your terminal prompt already starts with the environment name and ends in `\backend>`, both setup commands are already done; just run the Uvicorn command.

Leave that terminal running. Open [Swagger UI](http://127.0.0.1:8000/docs) in a browser to try the endpoints. Use a second terminal for command-line requests while the server is active. Press `Ctrl+C` in the server terminal to stop it. If port 8000 is already in use, stop the other server process or choose another port with `--port 8001`.

The command is `python -m uvicorn app.main:app --reload`:

- `python -m uvicorn` runs Uvicorn using the currently selected Python environment.
- `app.main:app` means the `app` object in `app/main.py`.
- `--reload` restarts the development server when source files change. Do not use it for production deployment.

## Requirements

- Python 3.12 or newer for a fresh environment. Several versions pinned in `requirements.txt` require Python 3.12+.
- The model artifacts under `backend/models/` for the prediction channels you want to use.
- PowerShell on Windows for the commands below.

If the backend is already running in your existing environment, you can install only the test dependencies as described in [Testing](#testing). Do not install the full `requirements.txt` into the repository's existing Python 3.11 environment; some pinned ML package versions are not available for it.

### Reproducing the model runtime

The checked-in scikit-learn artifacts are normalized to scikit-learn 1.9.1, and the XGBoost artifacts record version 3.2.0. These versions are pinned in `requirements.txt`; using different versions can produce model-loading warnings or incompatible predictions. The root `environment.yml` defines the Python 3.12 training/runtime environment and installs the same pinned requirements.

To reproduce the Conda environment from the repository root, run:

```powershell
conda env create -f environment.yml
conda activate cos30049
python -m pip install -r backend\requirements-test.txt
```

Or follow [Install](#install) to create the equivalent virtual environment. Verify the runtime from the activated environment:

```powershell
python -c "import sklearn, xgboost; print('scikit-learn', sklearn.__version__); print('xgboost', xgboost.__version__)"
```

Use this environment for model training scripts and notebooks as well as API serving. Select the `cos30049` Conda environment or `.venv-backend` as the notebook kernel before training, and keep estimator artifacts with the pinned dependency versions used to create them.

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

To check that the server responds, use `/api/health`:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/health
```

To send a sample SMS request from PowerShell:

```powershell
Invoke-RestMethod `
  -Method Post `
  -Uri http://127.0.0.1:8000/api/predict/sms `
  -ContentType "application/json" `
  -Body '{"text":"Your package is waiting. Follow this link to reschedule."}'
```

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
| `POST` | `/api/predict/malware/file` | Automatically classify a PE `.exe` or Android/PE CSV/JSON feature file |
| `POST` | `/api/predict/malware/batch` | Scan up to 20 files at once; each `.exe`, CSV row or JSON list item is one scan |
| `GET` | `/api/features/{channel}` | List loaded feature names for `android` or `pe` |
| `GET` | `/api/history` | List recent prediction records |
| `GET` | `/api/history/stats` | Count history records by channel and label |
| `GET` | `/api/history/dashboard` | Dashboard summary: today vs. same time yesterday, threat distribution, 24 hourly buckets, recent scans |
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

The single malware file endpoint accepts multipart form data with a `file` field. The backend identifies the model automatically; callers do not select a channel:

- A PE `.exe` is routed to the PE model and inspected statically: the backend extracts PE import-table features. It does not execute or retain the uploaded bytes. Invalid PE files and files with no recognized imports are rejected.
- A CSV or JSON feature file is routed by comparing its feature names with the loaded Android and PE model schemas. CSV must be UTF-8, have a header and exactly one data row; non-model columns (such as labels or metadata) are ignored. JSON uses `{"features": {"feature_name": 1}}`.
- If feature names match both models equally, or match neither model, the request is rejected rather than guessing. The prediction response's `channel` identifies which model was used.
- Android input is a feature vector, not an APK. Raw `.apk` files are not supported because the current Android model has no APK feature extractor.
- PDF, DOC, XLS, and ZIP uploads are not supported by these malware models.

All uploads have a 25 MB limit. Optional `sender` and `receivedAt` fields are recorded as scan-history context; they are not model inputs. Older per-channel JSON prediction routes remain available for compatibility but are hidden from Swagger UI.

### Batch upload

`POST /api/predict/malware/batch` accepts multipart form data with one or more `files` fields (at most 20) plus the same optional `sender` and `receivedAt` fields. Each file follows the single-file rules above, except that a CSV may contain up to 200 data rows and a JSON file may contain a list of up to 200 `{"features": {...}}` objects. Every `.exe`, CSV row and JSON list item becomes one scan and is saved to history (CSV previews include the row number).

A file or row that fails does not stop the rest of the batch: it appears in `items` with `ok: false` and an `error` message. The response also gives `total`, `succeeded`, `failed` and `label_counts` for a summary chart.

### Prediction response

Successful predictions include an opaque UUID `id`, channel, label, confidence and threat scores, risk score, trust score, model agreement, automated action, model votes, class probabilities and the top contributing features. Malware responses can also include a category, candidate label, and unknown feature names. For PE predictions, `label: "uncertain"` means the model's candidate is below the confidence required for an automated decision; `candidate_label` and `class_probabilities` show the model's lean.

This is a single-user demo and does not authenticate users or provide owner-scoped access. History endpoints expose scan summaries but no submitted message/file content. Text-scan explanations in saved reports redact source words and spans while retaining contribution values; the immediate scan response still includes the full explanations for the current report. Summaries expire after 24 hours and are purged at startup and on database-backed requests. Existing stored previews are redacted during startup migration.

Scores are on a 0–100 scale:

- `risk_score`: how dangerous the input looks, `P(harmful) × 100`. Higher means more dangerous.
- `trust_score`: how far the verdict can be trusted. It is the ensemble's confidence in the chosen label, reduced when the models disagree: `trust = 100 × confidence × (0.5 + 0.5 × agreement)`, where `agreement` is the weighted share of models that voted for the final label. With all models agreeing, trust equals confidence; if every model disagrees, it is halved. The formula is in `app/services/scoring.py`.

A scan whose trust score is below 85 (the `0.85` confidence threshold) is sent for human review instead of being passed or blocked automatically. PE malware scoring also uses a `0.70` malware threshold. Both thresholds are configured in `app/config.py`.

### Top contributing features

Every immediate prediction response includes `top_features`: up to 10 features (set by `EXPLAIN_TOP_K` in `app/config.py`) ranked by how strongly they pushed this result, for the explainability chart. Each item has `feature`, a readable `display_name`, the input `value`, a signed `contribution` (positive pushes towards the harmful class) and `direction` (`threat` or `safe`). In saved email/SMS reports, source terms are replaced with generic labels so the contribution chart and history signal counts work without retaining words from the message. `explained_by` names the model used:

- **Email and SMS:** the TF-IDF linear model (Logistic Regression for email, Linear SVM for SMS); contribution = TF-IDF weight × model coefficient. Terms are the cleaned words the model sees, with link, money and number placeholders shown as `[link]`, `[money amount]` and `[number]`. DistilBERT is not explained directly because that would be too slow per request.
- **Android and PE:** the XGBoost model's per-prediction contributions (TreeSHAP, in log-odds). For PE, a feature with `value: 0` means the import is absent, and its absence still affects the score.

If the explaining model fails to load, predictions still work and `top_features` is empty.

Email and SMS responses also include `highlights` and `indicators`. A highlight maps a contributing text feature to one or more matching spans in the submitted text and includes `field`, `start`, `end`, `text`, `feature`, `direction` and `contribution`. Offsets are zero-based, end-exclusive Python string positions, relative to the indicated validated `text`, `subject` or `body` field (surrounding whitespace is trimmed by request validation). URL, money and number model tokens map back to their original source spans. `indicators` are deterministic rule matches (currently URLs, urgency language, credential/account requests and prize/money offers); each includes a `code`, `label`, `severity`, `field`, `start`, `end` and `text`. These are signals for review, not verdicts. Malware predictions return empty arrays for both fields.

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
  On startup the app adds any new nullable columns (such as `risk_score`, `trust_score` and `action_status`) to an existing `scans` table, so older `scans.db` files keep working without being deleted.
- **CORS:** `ALLOWED_ORIGINS` is a comma-separated environment variable; it defaults to `http://localhost:5173`.
- **Model paths, ensemble weights, and confidence threshold:** configured in `app/config.py`.
- **Input and response validation:** defined in `app/schemas.py`.
- **PE model training:** run `python scripts/train_pe_model.py` from `backend`. It fits the current import-feature schema from `data/processed/malware/basic/pe_train.csv`, validates the chosen threshold on a stratified validation split, reports metrics on `pe_test.csv`, and saves the XGBoost model and matching feature columns under `models/basic_malware_model/`.

Keep local model artifacts and databases in their expected locations, and do not commit credentials or private data.

## Project layout

- `app/main.py`: creates the FastAPI app, registers routes and initializes the database/models.
- `app/routers/`: HTTP endpoints for predictions, malware features, and scan history.
- `app/schemas.py`: Pydantic request and response models.
- `app/services/`: text preprocessing, model loading, malware inference, and ensemble logic.
- `app/db.py` and `app/orm.py`: database engine, request sessions, and SQLAlchemy scan-history model.
- `models/`: local serialized model artifacts.
- `tests/`: unit, integration, system, acceptance, security and performance tests (see Testing).

## Where to write backend code

When adding or changing functionality, keep each layer in its usual place:

1. **Request/response shape:** add or update a Pydantic model in `app/schemas.py`. FastAPI uses it to validate JSON and document the endpoint.
2. **Business or model logic:** put preprocessing and inference in `app/services/`. Keep model loading/inference out of the route handler.
3. **HTTP endpoint:** add the route to the relevant file in `app/routers/`. Use `APIRouter`, declare the HTTP method/path, accept the schema as a parameter, and return the documented response shape.
4. **Register a new router:** if you created a new router file, include its router in `app/main.py` with `app.include_router(...)`.
5. **Test it:** add focused tests in `tests/`. Use the test client's in-memory database and mock expensive model inference for predictable API tests.
6. **Run and try it:** start Uvicorn with `--reload`, then use Swagger UI's **Try it out** or the PowerShell request example above.

For example, the existing SMS route is in `app/routers/predict.py`, its input model is `TextInput` in `app/schemas.py`, and inference is delegated to the text service in `app/services/text_llm_service.py`. The `app` object includes that router from `app/main.py`.

Here is the shape of a small read-only route. It is an example only; do not add it unless you want an `/api/example` endpoint:

```python
from fastapi import APIRouter

router = APIRouter(prefix="/api/example", tags=["example"])


@router.get("")
def read_example():
    return {"message": "Hello from FastAPI"}
```

Save a new router in `app/routers/`, then import and register `router` in `app/main.py` with `app.include_router(router)`. For a route that accepts JSON, define a Pydantic request model in `app/schemas.py` and use it as the route function's body parameter. Put reusable processing in a service, and add tests for both valid and invalid requests.

## Testing

From the `backend` directory, install the test dependencies and run the test suite:

```powershell
python -m pip install -r requirements-test.txt
python -m pytest
```

The tests use an in-memory database and small stand-in models (`tests/stand_in_models.py`), so they run in seconds and never touch `scans.db`. Expected result: every test passes; real-model tests are skipped unless requested.

### Test levels

Tests are grouped into the four levels of functional testing. Run one level with `-m`:

| Command | Level | What it covers |
|---|---|---|
| `python -m pytest -m unit` | Unit | One function or class on its own: schemas, scoring, preprocessing, explainers, language check. |
| `python -m pytest -m integration` | Integration | API routes working with the database and services (every test that uses the `client` fixture). |
| `python -m pytest -m system` | System | Complete workflows: scan, reopen, report, delete and 24-hour expiry (`test_scan_lifecycle.py`). |
| `python -m pytest -m acceptance` | Acceptance | User stories, such as "check a suspicious SMS" (`test_acceptance.py`). |

Non-functional tests have their own markers: `-m security` (`test_security.py`) and `-m performance` (`test_performance.py`).

`tests/conftest.py` tags each existing test as `unit` or `integration` automatically; new system and acceptance files set their level with `pytestmark`.

### Test design techniques

- **Equivalence partitioning and boundary values:** `test_input_boundaries.py` (text lengths, feature counts, upload size, History filters, 24-hour retention, language-check thresholds).
- **Decision table:** `test_recommendation_decision_table.py` (when a scan is blocked, allowed or sent for human review).
- **State transitions:** `test_scan_lifecycle.py` (saved, reported, deleted, expired).
- **Error guessing:** invalid files, injection strings and empty feature rows in the files above.

Test IDs (such as `BV-12` or `DT-03`) appear in the test names and match the test-case table in the project report.

### Real models

`test_real_models.py` loads the real files from `models/` and checks known examples, the result contract, deterministic output and harmless formatting changes. It is slow, so it runs only when asked:

```powershell
python -m pytest -m model --run-models
```

### HTML test report

```powershell
python -m pytest --html="$HOME\Downloads\test-report.html" --self-contained-html
```

Open the file in a browser to see every test with its result and duration. It is saved outside the repository so it is not committed by mistake.

The tests check how the application handles results, not how accurate the models are. Model accuracy (precision, recall, F1) was measured in Assignment 2. Use the pinned runtime above to avoid scikit-learn and XGBoost serialization-version warnings.

## Common issues

- **`cd backend` says the path does not exist:** check the prompt. If it already shows `...\backend>`, you are already in that directory.
- **`No module named pip`:** run `python -m ensurepip --upgrade`, then retry the appropriate install command.
- **No module named pytest:** run `python -m pip install -r requirements-test.txt` from `backend`.
- **Full dependency install rejects a package version:** confirm the selected Python version meets the package pins in `requirements.txt`; the current pins require Python 3.12+.
- **A prediction returns `503`:** check `/api/health` and the server logs for missing or unloadable model artifacts.
- **A request returns `422`:** compare the request body and feature names with the schema and examples in `/docs`.
- **A history deletion returns `404`:** confirm the scan ID exists; the API does not delete a record that is not found.
