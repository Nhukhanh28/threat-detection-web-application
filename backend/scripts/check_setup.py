"""Check the Python environment and model artifacts required by the API."""
import importlib
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.config import PATHS  # noqa: E402


REQUIRED_MODULES = (
    "fastapi",
    "uvicorn",
    "sqlalchemy",
    "numpy",
    "pandas",
    "sklearn",
    "xgboost",
    "joblib",
    "torch",
    "transformers",
)

REQUIRED_FILES = {
    "email_classical": (
        "tfidf_vectorizer.pkl",
        "logistic_regression_model.pkl",
    ),
    "email_distilbert": (
        "config.json",
        "model.safetensors",
        "tokenizer.json",
        "tokenizer_config.json",
    ),
    "sms_classical": (
        "tfidf_vectorizer.pkl",
        "linear_svc_model.pkl",
    ),
    "sms_distilbert": (
        "config.json",
        "model.safetensors",
        "tokenizer.json",
        "tokenizer_config.json",
    ),
    "android": (
        "count_cols.pkl",
        "binary_xgb_model.pkl",
        "binary_rf_model.pkl",
    ),
    "pe": (
        "feature_columns.pkl",
        "binary_xgb_model.pkl",
        "binary_rf_model.pkl",
    ),
}


def main() -> int:
    failures = 0
    print(f"Python {sys.version.split()[0]}")
    if sys.version_info < (3, 12):
        print("  [FAIL] Python 3.12 or newer is required.")
        failures += 1
    else:
        print("  [PASS] Python version")

    print("\nRequired packages:")
    for module_name in REQUIRED_MODULES:
        try:
            module = importlib.import_module(module_name)
        except (ImportError, OSError) as exc:
            print(f"  [FAIL] {module_name}: {exc}")
            failures += 1
        else:
            version = getattr(module, "__version__", "installed")
            print(f"  [PASS] {module_name} {version}")

    print("\nRequired model files:")
    for path_key, filenames in REQUIRED_FILES.items():
        missing = []
        for name in filenames:
            path = PATHS[path_key] / name
            if not path.is_file():
                missing.append(name)
            elif path.suffix in {".safetensors", ".bin"}:
                with path.open("rb") as model_file:
                    if model_file.read(128).startswith(b"version https://git-lfs.github.com/spec/v1"):
                        missing.append(f"{name} (Git LFS pointer; run git lfs pull)")
        if missing:
            print(f"  [FAIL] {path_key}: {', '.join(missing)}")
            failures += len(missing)
        else:
            print(f"  [PASS] {path_key}: {PATHS[path_key]}")

    if failures:
        print(f"\nSetup check failed: {failures} problem(s). See the setup instructions in README.md.")
        return 1

    print("\nSetup check passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
