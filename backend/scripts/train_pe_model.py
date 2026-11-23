import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from xgboost import XGBClassifier

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.config import PATHS, PE_MALWARE_THRESHOLD  # noqa: E402


def metrics(y_true: np.ndarray, scores: np.ndarray) -> tuple[float, float]:
    predicted = scores >= PE_MALWARE_THRESHOLD
    benign = y_true == 0
    malware = y_true == 1
    false_positive_rate = float((predicted & benign).sum() / benign.sum())
    malware_recall = float((predicted & malware).sum() / malware.sum())
    return false_positive_rate, malware_recall


def main() -> None:
    data_dir = BACKEND_DIR / "data" / "processed" / "malware" / "basic"
    train = pd.read_csv(data_dir / "pe_train.csv")
    test = pd.read_csv(data_dir / "pe_test.csv")
    if "malware" not in train or "malware" not in test:
        raise ValueError("Both PE datasets must contain a 'malware' target column")

    feature_columns = [column for column in train.columns if column != "malware"]
    if set(test.columns) != set(train.columns):
        raise ValueError("PE train and test datasets must have the same columns")
    X = train.loc[:, feature_columns]
    y = train["malware"].astype(int)
    X_test = test.loc[:, feature_columns]
    y_test = test["malware"].astype(int).to_numpy()
    if set(y.unique()) != {0, 1}:
        raise ValueError("The PE training labels must contain both 0 (benign) and 1 (malware)")
    if not np.isfinite(X.to_numpy(dtype=float)).all() or not np.isfinite(X_test.to_numpy(dtype=float)).all():
        raise ValueError("PE features must contain only finite numbers")

    X_fit, X_validation, y_fit, y_validation = train_test_split(
        X,
        y,
        test_size=0.2,
        stratify=y,
        random_state=42,
    )
    benign_to_malware_ratio = float((y_fit == 0).sum() / (y_fit == 1).sum())
    model = XGBClassifier(
        n_estimators=150,
        max_depth=5,
        learning_rate=0.05,
        subsample=0.8,
        colsample_bytree=0.8,
        scale_pos_weight=benign_to_malware_ratio,
        eval_metric="logloss",
        n_jobs=1,
        random_state=42,
    )
    model.fit(X_fit, y_fit)

    validation_fpr, validation_recall = metrics(
        y_validation.to_numpy(),
        model.predict_proba(X_validation)[:, 1],
    )
    if validation_fpr > 0.10:
        raise RuntimeError(
            f"Threshold {PE_MALWARE_THRESHOLD:.2f} exceeds the 10% validation false-positive target "
            f"({validation_fpr:.1%})"
        )

    test_fpr, test_recall = metrics(y_test, model.predict_proba(X_test)[:, 1])
    model_dir = PATHS["pe"]
    joblib.dump(model, model_dir / "binary_xgb_model.pkl")
    joblib.dump(feature_columns, model_dir / "feature_columns.pkl")

    print(f"Saved PE XGBoost model with {len(feature_columns)} import features.")
    print(
        f"Validation at threshold {PE_MALWARE_THRESHOLD:.2f}: "
        f"false-positive rate {validation_fpr:.1%}, malware recall {validation_recall:.1%}"
    )
    print(
        f"Held-out test at threshold {PE_MALWARE_THRESHOLD:.2f}: "
        f"false-positive rate {test_fpr:.1%}, malware recall {test_recall:.1%}"
    )


if __name__ == "__main__":
    main()
