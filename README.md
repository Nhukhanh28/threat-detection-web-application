# COS30049 Assignment 2 - Banking Spam, Phishing and Malware Detection
Group HCMC_COS30049.2 - Bug Bytes

Four detection tasks: **Email phishing**, **SMS spam**, **Android malware**, **Windows PE malware**.

---
## STEP 0 - Installments
1. **VS Code** - https://code.visualstudio.com
2. VS Code extensions: **Python** and **Jupyter** (Extensions icon on the left, search, Install).
3. **Python 3.10 or 3.11** - https://www.python.org/downloads.
4. **Git** - https://git-scm.com

## STEP 1 - Get the project
```
git clone <REPO_URL>
cd <REPO_FOLDER_NAME>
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
|   |-- check_setup.py         <- RUN THIS FIRST (checks everything)
|   `-- find_notebook_issues.py<- teammate checker for notebooks
|-- Notebooks/                 <- all .ipynb files
|-- Data/
|   |-- raw/                   <- original downloads (not needed to run)
|   `-- processed/
|       |-- Phishing_Email_Dataset/   email_train_shared.csv, email_test_shared.csv
|       |-- SMS_Spam_Collection/      train.csv, test.csv
|       `-- malware/
|           |-- android/              train.csv, test.csv
|           `-- basic/                pe_train.csv, pe_test.csv
|-- Models/
|   |-- phishing_email_distilbert_model/   config.json, model.safetensors, tokenizer files
|   |-- sms_distilbert_model/              config.json, model.safetensors, tokenizer files
|   |-- SMS_models/                        logistic_regression_model.pkl, linear_svc_model.pkl, tfidf_vectorizer.pkl
|   |-- android_malware_model/             *.pkl files
|   `-- basic_malware_model/               *.pkl files
`-- Visualizations/            <- figures are saved here automatically
```
> If a file is in the wrong folder, `check_setup.py` prints **[FAIL]** with the exact path expected.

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

### Option D - install script (Windows, macOS, or Linux)
Run the matching command from the project root. The script creates `.venv` if needed and installs `requirements.txt`:

Windows PowerShell:
```powershell
.\scripts\install.ps1
```

macOS/Linux:
```sh
bash scripts/install.sh
```

Both scripts require Python 3.10 or 3.11. After installation, continue to Step 4 to select `.venv` in VS Code.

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

## STEP 6 - Run order (do it in this order)
Open each notebook from `Notebooks/`, then **Run All**.

| Order | Notebook | What it does |
|---|---|---|
| 1 | `Kaggle_Phishing_Email_Processing.ipynb` | Cleans email data (already-processed CSVs are provided, this is optional) |
| 2 | `NhuKhanh_Baseline_Models.ipynb` | SMS/baseline models |
| 3 | `PhuongNguyen-LLMs-DistilBERT-email.ipynb` | Fine-tunes / loads DistilBERT (email) |
| 4 | `PhuongNguyen-LLMs-DistilBERT-SMS.ipynb` | Fine-tunes / loads DistilBERT (SMS) |
| 5 | `NguyenAnh_Android_Malware.ipynb` | Android malware EDA + models |
| 6 | `NguyenAnh_Basic_Malware.ipynb` | Windows PE EDA + models |
| 7 | `PhuongNguyen_TestingModel.ipynb` | Evaluates and compares saved models |

> Processed data is already included, so notebooks 2-7 can be run directly without re-doing the processing.
> DistilBERT training is slow on CPU. To save time, use the supplied models in `Models/` and run only the evaluation cells.

## Large model files
`model.safetensors` (about 268 MB each) is above GitHub's 100 MB limit. Either:
- it is stored with **Git LFS** (run `git lfs install` once, then `git clone` / `git lfs pull`), or
- download the `Models/` folder from: `<SHARED_LINK>` and place it in the project root.

## Common problems
| Message | Fix |
|---|---|
| `File not found: ...` | File is in the wrong folder. Compare with Step 2. |
| `ModuleNotFoundError` | Environment not activated or Step 3 not finished. |
| `Could not load ... .pkl` | Version mismatch. Reinstall using `requirements.txt`. |
| Kernel not found | Redo Step 4. |
| DistilBERT very slow | Normal on CPU. Use the supplied model, skip training cells. |

## For teammates - BEFORE you push
1. Replace Colab code with the first-cell template in `docs/NOTEBOOK_TEMPLATES.md`.
2. Wrap every file read/write with `src/safe_io.py` (try/except with clear messages).
3. Under **every chart** add a markdown cell: what it shows, the trend, what it means.
4. Run `python scripts/find_notebook_issues.py` and fix everything it lists.
5. Restart kernel > **Run All** with no errors. Then ask one teammate to test from a **fresh clone**.

## Team
Pham Phuong Nguyen, Nguyen Dang Nguyen Anh, Le Ngoc Minh Trang, Phan Nguyen Nhu Khanh
