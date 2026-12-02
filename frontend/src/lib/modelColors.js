// One colour per model, the same on every chart (Detection Report votes, Model Info).
// Colour follows the model, never its rank or verdict, so a model keeps its colour
// on every page. The weighted ensemble is always ENSEMBLE_COLOR.
// Checked with a colour-vision validator for every set of models shown side by side.
// Red is left out on purpose: the app uses it to mean "threat".
export const ENSEMBLE_COLOR = '#257de0'; // blue

export const MODEL_COLORS = {
  distilbert: '#6a4ce2', // violet
  tfidf_lr: '#f2a600', // yellow (logistic regression on TF-IDF words)
  logistic_regression: '#f2a600', // yellow (same algorithm on file features)
  tfidf_nb: '#008a17', // green (Naive Bayes; Model Info only, not deployed)
  tfidf_svm: '#ee7fac', // magenta
  xgboost: '#00b894', // aqua
  random_forest: '#f47230', // orange
};

const FALLBACK_COLOR = '#8a96a3'; // a model added later without a colour yet

export function modelColor(key) {
  if (key === 'ensemble') return ENSEMBLE_COLOR;
  return MODEL_COLORS[key] ?? FALLBACK_COLOR;
}
