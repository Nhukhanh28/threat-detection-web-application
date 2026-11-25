"""Per-prediction explanations for the explainability chart.

Each explainer returns the top contributing features for ONE input, as a list of
dicts that match schemas.FeatureContribution:

    feature       raw model feature (TF-IDF term, API import or system call)
    display_name  readable label for the chart
    value         the feature's value for this input (TF-IDF weight, count or 0/1 flag)
    contribution  signed effect on the harmful class; positive pushes towards
                  threat, negative pushes towards safe
    direction     "threat" or "safe"

Text channels use the linear TF-IDF model: contribution = tfidf value x coefficient.
Malware channels use XGBoost's built-in per-prediction contributions (TreeSHAP),
measured in log-odds.
"""
import numpy as np

# Placeholder tokens produced by text_preprocessing, shown in plain words
TOKEN_LABELS = {
    "urltoken": "[link]",
    "url_token": "[link]",
    "moneytoken": "[money amount]",
    "numtoken": "[number]",
}


def _item(feature: str, value: float, contribution: float) -> dict:
    return {
        "feature": feature,
        "display_name": TOKEN_LABELS.get(feature, feature),
        "value": round(float(value), 4),
        "contribution": round(float(contribution), 4),
        "direction": "threat" if contribution > 0 else "safe",
    }


def _top(features, values, contributions, top_k: int) -> list[dict]:
    contributions = np.asarray(contributions, dtype=float)
    keep = np.flatnonzero(np.abs(contributions) > 1e-9)
    order = keep[np.argsort(-np.abs(contributions[keep]), kind="stable")][:top_k]
    return [_item(str(features[i]), values[i], contributions[i]) for i in order]


class LinearTextExplainer:
    """Explains a TF-IDF + linear model (Logistic Regression or Linear SVM)."""

    def __init__(self, vectorizer, model, name: str):
        coef = getattr(model, "coef_", None)
        if coef is None:
            raise ValueError(f"{name} has no coefficients to explain")
        coef = np.asarray(coef.toarray() if hasattr(coef, "toarray") else coef, dtype=float)
        if coef.ndim != 2 or coef.shape[0] != 1:
            raise ValueError(f"{name} is not a binary linear model")
        self.vectorizer = vectorizer
        self.coef = coef[0]
        self.terms = vectorizer.get_feature_names_out()
        if len(self.terms) != len(self.coef):
            raise ValueError(f"{name} does not match its TF-IDF vectorizer")
        self.name = name

    def explain(self, text: str, top_k: int = 10) -> list[dict]:
        row = self.vectorizer.transform([text]).tocsr()
        idx, values = row.indices, row.data
        contributions = values * self.coef[idx]
        return _top(self.terms[idx], values, contributions, top_k)


class TreeContributionExplainer:
    """Explains an XGBoost binary classifier with its per-prediction contributions."""

    def __init__(self, model, name: str):
        if not hasattr(model, "get_booster"):
            raise ValueError(f"{name} is not an XGBoost model")
        self.booster = model.get_booster()
        self.name = name

    def explain(self, X, top_k: int = 10) -> list[dict]:
        import xgboost as xgb  # imported here so a missing xgboost only disables explanations

        values = np.asarray(X, dtype=float)
        columns = list(X.columns)
        # Keep column names when the model was trained with them; otherwise pass plain values
        if self.booster.feature_names == columns:
            matrix = xgb.DMatrix(values, feature_names=columns)
        else:
            matrix = xgb.DMatrix(values)
        contribs = self.booster.predict(matrix, pred_contribs=True, validate_features=False)
        contribs = np.asarray(contribs, dtype=float)
        if contribs.ndim == 3:  # multi-class output: keep the harmful class
            contribs = contribs[:, -1, :]
        per_feature = contribs[0, :-1]  # the last column is the bias term
        return _top(columns, values[0], per_feature, top_k)
