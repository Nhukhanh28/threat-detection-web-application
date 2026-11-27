"""Teammate checker:  python scripts/find_notebook_issues.py
Scans the repository's notebooks/*.ipynb and reports:
 1. Colab/Drive paths that will break locally
 2. Chart cells NOT followed by a markdown insight cell
 3. read_csv / joblib.load / to_csv / savefig calls not inside try/except"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CHART = re.compile(r"(plt\.show|\.plot\(|sns\.|plt\.figure|plt\.subplots|ConfusionMatrixDisplay|\.hist\()")
RISKY = re.compile(r"(read_csv|joblib\.load|joblib\.dump|\.to_csv|savefig|from_pretrained|save_pretrained)")
COLAB = re.compile(r"(/content/|drive\.mount|google\.colab|MyDrive)")

def src(c): return "".join(c.get("source", ""))

total = 0
nbs = sorted((ROOT / "notebooks").glob("*.ipynb"))
if not nbs:
    print(f"No notebooks found in {ROOT / 'notebooks'}."); sys.exit(1)

for nb in nbs:
    try:
        cells = json.loads(nb.read_text(encoding="utf-8"))["cells"]
    except Exception as e:
        print(f"[ERROR] Cannot read {nb.name}: {e}"); total += 1; continue
    print(f"\n=== {nb.name} ===")
    for i, c in enumerate(cells):
        if c["cell_type"] != "code": continue
        s = src(c)
        if COLAB.search(s):
            print(f"  cell {i}: COLAB PATH/IMPORT -> replace with `from src.config import PATHS`"); total += 1
        if CHART.search(s):
            nxt = cells[i + 1] if i + 1 < len(cells) else None
            if not nxt or nxt["cell_type"] != "markdown":
                print(f"  cell {i}: chart has NO markdown insight cell after it"); total += 1
        if RISKY.search(s) and "try:" not in s:
            print(f"  cell {i}: file read/write without try/except -> use src/safe_io.py"); total += 1
print(f"\nTOTAL ISSUES: {total}")
sys.exit(1 if total else 0)
