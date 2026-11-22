"""Run this FIRST:  uv run python backend/scripts/check_setup.py

Prints PASS/FAIL for Python version, libraries, and every required file."""
import sys, importlib
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.config import PATHS

fails = 0
print(f"Python {sys.version.split()[0]}")
if not ((3, 10) <= sys.version_info[:2] < (3, 13)):
    print("  [WARN] Python 3.10 or 3.11 is recommended."); 

for lib in ["pandas","numpy","sklearn","xgboost","joblib","matplotlib","seaborn","torch","transformers","datasets","accelerate","evaluate","nbformat"]:
    try:
        m = importlib.import_module(lib)
        print(f"  [PASS] {lib} {getattr(m,'__version__','')}")
    except ImportError:
        print(f"  [FAIL] {lib} is not installed -> redo README Step 3"); fails += 1

print("\nRequired files:")
for name, p in PATHS.items():
    if p.is_dir():
        ok = any(f.name != ".gitkeep" for f in p.iterdir())  # folder must hold real files
    else:
        ok = p.is_file()
    print(f"  [{'PASS' if ok else 'FAIL'}] {name}: {p}")
    fails += 0 if ok else 1

print("\nRESULT:", "ALL GOOD" if fails == 0 else f"{fails} problem(s) - fix the FAIL lines above")
sys.exit(1 if fails else 0)
