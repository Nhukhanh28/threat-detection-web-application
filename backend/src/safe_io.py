"""Safe loading/saving helpers with clear, human-readable error messages.

Use these instead of raw pd.read_csv / joblib.load / plt.savefig in notebooks.
Each helper prints WHAT went wrong and HOW to fix it, then re-raises so the
notebook stops instead of continuing with bad data.
"""
from pathlib import Path
import joblib
import pandas as pd


def safe_read_csv(path, **kwargs) -> pd.DataFrame:
    path = Path(path)
    try:
        df = pd.read_csv(path, **kwargs)
        print(f"[OK] Loaded {path.name}: {df.shape[0]:,} rows x {df.shape[1]:,} columns")
        return df
    except FileNotFoundError:
        print(f"[ERROR] File not found: {path}\n"
              f"  Fix: put the file at exactly this location (see README, 'Folder layout').")
        raise
    except pd.errors.EmptyDataError:
        print(f"[ERROR] {path.name} is empty. Re-download it from the shared Drive.")
        raise
    except pd.errors.ParserError as e:
        print(f"[ERROR] {path.name} could not be parsed as CSV: {e}")
        raise
    except UnicodeDecodeError:
        print(f"[ERROR] Encoding problem in {path.name}. Try encoding='latin1'.")
        raise
    except PermissionError:
        print(f"[ERROR] No permission to read {path}. Close it in Excel and retry.")
        raise


def safe_load_joblib(path):
    path = Path(path)
    try:
        obj = joblib.load(path)
        print(f"[OK] Loaded model/object: {path.name}")
        return obj
    except FileNotFoundError:
        print(f"[ERROR] Model file not found: {path}\n"
              f"  Fix: download it into the Models/ folder (see README) or run the training notebook first.")
        raise
    except (ModuleNotFoundError, ImportError) as e:
        print(f"[ERROR] A library needed to open {path.name} is missing: {e}\n"
              f"  Fix: re-run the install step in README (Step 3).")
        raise
    except Exception as e:  # version mismatch, corrupt pickle, etc.
        print(f"[ERROR] Could not load {path.name}: {e}\n"
              f"  Likely cause: scikit-learn/xgboost version differs from training. Use requirements.txt versions.")
        raise


def safe_save_joblib(obj, path):
    path = Path(path)
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(obj, path)
        print(f"[OK] Saved: {path}")
    except PermissionError:
        print(f"[ERROR] No permission to write {path}. Choose a writable folder.")
        raise
    except OSError as e:
        print(f"[ERROR] Could not save {path}: {e} (disk full or invalid path?)")
        raise


def safe_save_fig(fig, filename, folder):
    folder = Path(folder)
    try:
        folder.mkdir(parents=True, exist_ok=True)
        out = folder / filename
        fig.savefig(out, dpi=150, bbox_inches="tight")
        print(f"[OK] Figure saved: {out}")
    except OSError as e:
        print(f"[ERROR] Could not save figure {filename}: {e}")
        raise


def safe_load_hf_model(folder):
    """Load a fine-tuned DistilBERT folder (config.json + model.safetensors + tokenizer files)."""
    folder = Path(folder)
    try:
        from transformers import AutoModelForSequenceClassification, AutoTokenizer
        tok = AutoTokenizer.from_pretrained(folder)
        model = AutoModelForSequenceClassification.from_pretrained(folder)
        print(f"[OK] Loaded DistilBERT from {folder.name}")
        return tok, model
    except OSError:
        print(f"[ERROR] DistilBERT folder incomplete or missing: {folder}\n"
              f"  Needs: config.json, model.safetensors, tokenizer.json, tokenizer_config.json.\n"
              f"  Fix: see README 'Large model files' (Git LFS or the shared download link).")
        raise
    except ImportError:
        print("[ERROR] transformers/torch not installed. Re-run README Step 3.")
        raise
