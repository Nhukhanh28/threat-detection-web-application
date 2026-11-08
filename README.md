# COS30049 Assignment 2 - Banking Spam, Phishing and Malware Detection
Group HCMC_COS30049.2 - Bug Bytes

Four detection tasks: **Email phishing**, **SMS spam**, **Android malware**, **Windows PE malware**.
Everything runs locally in **VS Code** (no Google Colab or Google Drive needed). The first cell of every notebook
also supports **Google Colab**: it tries to mount Drive and, if Colab is not available, falls back to the local project folder.

---
## STEP 0 - What you need installed (once)
1. **VS Code** - https://code.visualstudio.com
2. VS Code extensions: **Python** and **Jupyter** (Extensions icon on the left, search, Install).
3. **Python 3.10 or 3.11** - https://www.python.org/downloads (tick "Add Python to PATH" on Windows).
4. **Git** - https://git-scm.com

## STEP 1 - Get the project
```
git clone https://github.com/COS30049-InnovationProjectHCMC/cos30049-2-sept2026-asm2-group-4.git
cd cos30049-2-sept2026-asm2-group-4
```
Then in VS Code: **File > Open Folder** and choose this folder (the one that contains this README.md).

## STEP 2 - Folder layout (files MUST be in these exact places)
```
<project root>/
|-- README.md                  <- you are here
|-- requirements.txt           <- pip install list
|-- environment.yml            <- conda install file
|-- pyproject.toml             <- uv install file
|-- src/
|   |-- config.py              <- ALL file paths live here
|   `-- safe_io.py             <- safe load/save with clear error messages
|-- scripts/
|   |-- check_setup.py             <- RUN THIS FIRST (checks everything)
|   |-- find_notebook_issues.py    <- teammate checker for notebooks
|   `-- fix_colab_notebooks.py     <- converts a Colab notebook to run locally
|-- Notebooks/                 <- the 8 notebooks (see Step 6)
|-- Data/
|   |-- raw/                   <- original downloads (OPTIONAL, only to redo preprocessing)
|   |     CEAS_08.csv, SMS_Spam_Collection_1.csv, SMS_Spam_Collection_2.csv, CSV.zip, archive.zip
|   `-- processed/
|       |-- Phishing_Email_Dataset/   email_train_shared.csv, email_test_shared.csv
|       |-- SMS_Spam_Collection/      train.csv, test.csv
|       `-- malware/
|           |-- android/              train.csv, test.csv
|           `-- basic/                pe_train.csv, pe_test.csv
|-- Models/
|   |-- phishing_email_distilbert_model/   config.json, model.safetensors, tokenizer files
|   |-- Phishing_models/                   tfidf_vectorizer.pkl, logistic_regression_model.pkl, naive_bayes_model.pkl
|   |-- sms_distilbert_model/              config.json, model.safetensors, tokenizer files
|   |-- SMS_models/                        tfidf_vectorizer.pkl, logistic_regression_model.pkl, linear_svc_model.pkl
|   |-- android_malware_model/             binary_*.pkl, multiclass_rf_model.pkl, count_cols.pkl, ...
|   `-- basic_malware_model/               binary_xgb_model.pkl, feature_columns.pkl, ...
`-- Visualizations/            <- figures are saved here automatically by the notebooks
```
> If a file is in the wrong folder, `check_setup.py` prints **[FAIL]** with the exact path expected.
> Note: the three email baseline `.pkl` files go in `Models/Phishing_models/` (not directly in `Models/`).

## STEP 3 - Build the environment (pick ONE option)

### Option A - uv (fastest, recommended)
```
pip install uv
uv venv --python 3.11
uv pip install -r requirements.txt
```
Activate: Windows `.venv\Scripts\activate` | macOS/Linux `source .venv/bin/activate`

### Option B - conda
```
conda env create -f environment.yml
conda activate cos30049
```

### Option C - pip + venv
```
python -m venv .venv
```
Activate: Windows `.venv\Scripts\activate` | macOS/Linux `source .venv/bin/activate`
```
pip install --upgrade pip
pip install -r requirements.txt
```
If anything fails to import or a model will not load, install the exact tested versions instead:
`pip install -r requirements-lock.txt` (file created from the working environment, see "For teammates").

## STEP 4 - Tell VS Code which Python to use
1. Press **Ctrl+Shift+P** (Mac: Cmd+Shift+P).
2. Type **Python: Select Interpreter** and choose `.venv` (or `cos30049` for conda).
3. Open any notebook, click **Select Kernel** (top right), choose the same interpreter.

## STEP 5 - Check everything works (RUN THIS FIRST)
In the VS Code terminal:
```
python scripts/check_setup.py
```
Expect `RESULT: ALL GOOD`. If you see **[FAIL]**, fix that line (missing library -> redo Step 3, missing file -> Step 2) and run again.

## STEP 6 - Run order
The processed data and trained models are already included, so the **quick path** is: run the
**Testing** notebook (last row) and, if you like, any model notebook. Each notebook's first cell finds the project
folder itself, so just open the notebook, select the kernel and press **Run All**.

| # | Notebook (in `Notebooks/`) | Task | Needs raw data? |
|---|---|---|---|
| 1 | `Kaggle_Phishing_Email_Processing.ipynb` | Email: cleaning, deduplication, split, EDA | Yes (`Data/raw/CEAS_08.csv`), optional |
| 2 | `PhuongNguyen-LLMs-DistilBERT-email.ipynb` | Email: TF-IDF baselines + DistilBERT | No |
| 3 | `NhuKhanh_Baseline_Models.ipynb` | SMS: merging, cleaning, split, EDA (this is the SMS preprocessing notebook) | Yes (2 SMS CSVs), optional |
| 4 | `PhuongNguyen-LLMs-DistilBERT-SMS.ipynb` | SMS: TF-IDF classifiers + DistilBERT | No |
| 5 | `NguyenAnh_Android_Malware_Preprocessing.ipynb` | Android: cleaning, split, TF-IDF, PCA | Yes (`Data/raw/CSV.zip`), optional |
| 6 | `PhuongNguyen-ML-AndroidMalware.ipynb` | Android: classification + clustering | No |
| 7 | `NguyenAnh_Basic_Malware_Preprocessing.ipynb` | Windows PE: cleaning, split, EDA | Yes (`Data/raw/archive.zip`), optional |
| 8 | `PhuongNguyen_TestingModel.ipynb` | Loads every saved model, evaluates and compares them | No |

Run the two notebooks of one task in order (for example 1 then 2). Notebooks 2, 4 and 6 save the models used by notebook 8.

**DistilBERT (notebooks 2 and 4):** fine-tuning takes 30+ minutes on a GPU and many hours on a CPU. By default
`RETRAIN_DISTILBERT = False`, so the notebook **loads the supplied model from `Models/` and only evaluates it**.
Evaluating on a CPU still takes several minutes. Set it to `True` in the setup cell only if you want to train again.
The first run also downloads the `distilbert-base-uncased` tokenizer (internet needed once).

## Optional: run in Google Colab
1. Upload the **whole project folder** (including `src/`, `Data/`, `Models/` and `README.md`) to My Drive as `COS30049_Assignment2_Group4`
   (or set the environment variable `PROJECT_BASE_DIR` to another location).
2. Open a notebook from `Notebooks/` in Colab and choose Runtime > Run all. Allow access to Google Drive when asked.
3. The DistilBERT and testing notebooks install `transformers`, `datasets` and `accelerate` automatically in Colab.

## Large model files
`model.safetensors` (about 268 MB each) is above GitHub's 100 MB limit. Either:
- it is stored with **Git LFS** (run `git lfs install` once, then `git clone` / `git lfs pull`), or
- download the `Models/` folder from: `<SHARED_LINK>` and place it in the project root.

## Common problems
| Message | Fix |
|---|---|
| `File not found: ...` | File is in the wrong folder. Compare with Step 2. |
| `Cannot find the project root` | VS Code: open the project folder (File > Open Folder), not a single file. Colab: the whole project, including `src/`, must be in My Drive/COS30049_Assignment2_Group4. |
| `ModuleNotFoundError` | Environment not activated or Step 3 not finished. |
| `pyarrow requires NumPy 2.0 or newer` | `pip install -U "numpy>=2"` (uv: `uv pip install -U "numpy>=2"`), then redo Step 5. |
| `[FAIL] <library>: <ErrorName>: ...` in check_setup | The library is installed but broken. Read the error text. |
| Warning or error when loading a `.pkl` model | Library versions differ from training. Use `requirements-lock.txt`. |
| `The test file does not contain the feature columns the model expects` | Models and data come from different pipeline versions. Re-run the preprocessing and model notebooks of that task in order. |
| `Raw dataset not found` | That notebook is optional. Processed files are already included (see Step 6). |
| Kernel not found | Redo Step 4. |
| DistilBERT very slow | Normal on CPU. Keep `RETRAIN_DISTILBERT = False`. |

## For teammates - BEFORE you push
1. Notebook written in Colab? Run `python scripts/fix_colab_notebooks.py`. It adds the setup cell that works in both Colab and VS Code; then replace the `/content/...` paths it lists with `PATHS[...]` (templates: `docs/NOTEBOOK_TEMPLATES.md`).
2. Wrap every file read/write with `src/safe_io.py` (try/except with clear messages).
3. Under **every chart** add a markdown cell: what it shows, the trend, what it means.
4. Run `python scripts/find_notebook_issues.py` and fix everything it lists (target: `TOTAL ISSUES: 0`).
5. Restart kernel > **Run All** with no errors, then freeze the working versions: `pip freeze > requirements-lock.txt`.
6. Ask one teammate to test from a **fresh clone** (new folder, new environment, follow this README only).

## Team
Pham Phuong Nguyen, Nguyen Dang Nguyen Anh, Le Ngoc Minh Trang, Phan Nguyen Nhu Khanh
