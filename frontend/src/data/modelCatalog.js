// Static facts about each detection channel, from the group's Assignment 2 report
// (Sections 3-5, Tables 5.1.1, 5.2.1, 5.3.1 and 5.4.1). Live data (which models loaded,
// ensemble weights, review threshold) comes from GET /api/health instead.
//
// TODO(team): the SMS figures differ inside the Assignment 2 report. Table 5.2.1 gives
// DistilBERT F1 0.9581, but Appendix A and the Conclusion give accuracy 97.51% / F1 0.9406.
// Confirm the final numbers with whoever trained the SMS model and update both places.

export const MODEL_NAMES = {
  distilbert: 'Fine-tuned DistilBERT',
  tfidf_lr: 'TF-IDF + Logistic Regression',
  tfidf_nb: 'TF-IDF + Multinomial Naive Bayes',
  tfidf_svm: 'TF-IDF + Linear SVM',
  xgboost: 'XGBoost',
  random_forest: 'Random Forest',
  logistic_regression: 'Logistic Regression',
};

export const CHANNELS = [
  {
    id: 'email',
    title: 'Email phishing',
    task: 'Binary classification: legitimate or phishing',
    input: 'Email subject and body (sender and receiver addresses removed to stop shortcut learning)',
    dataset: 'CEAS_08 subset of the Kaggle Phishing Email Dataset (Alam, 2024)',
    size: '39,154 raw records, 32,791 after removing duplicates; 70/30 split (22,953 train / 9,838 test)',
    explanation: 'Top words from the TF-IDF Logistic Regression model (TF-IDF weight × coefficient)',
    metricNames: ['Accuracy', 'Phishing precision', 'Phishing recall', 'Phishing F1'],
    results: [
      { key: 'tfidf_nb', values: [0.9805, 0.9937, 0.9653, 0.9793] },
      { key: 'tfidf_lr', values: [0.9944, 0.994, 0.9943, 0.9942] },
      { key: 'distilbert', values: [0.9965, 0.9974, 0.9953, 0.9964] },
    ],
  },
  {
    id: 'sms',
    title: 'SMS spam (smishing)',
    task: 'Binary classification: ham or spam',
    input: 'Message text only',
    dataset: 'UCI SMS Spam Collection (Almeida et al.) combined with the Kaggle SMS Spam Dataset (Kumar, 2024)',
    size: '16,533 messages, 10,727 after cleaning (8,237 ham / 2,490 spam); 70/30 split (7,506 / 3,217)',
    explanation: 'Top words from the TF-IDF Linear SVM model (TF-IDF weight × coefficient)',
    metricNames: ['Accuracy', 'Spam precision', 'Spam recall', 'Spam F1'],
    results: [
      { key: 'tfidf_lr', values: [0.9473, 0.842, 0.9252, 0.8816] },
      { key: 'tfidf_svm', values: [0.9554, 0.8899, 0.9013, 0.8956] },
      { key: 'distilbert', values: [0.9885, 0.9691, 0.9475, 0.9581] },
    ],
  },
  {
    id: 'android',
    title: 'Android malware',
    task: 'Binary classification (benign or malware) plus malware family (5 classes)',
    input: 'Counts of system calls and binder calls recorded while the app ran (not the APK file itself)',
    dataset: 'CICMalDroid 2020, Canadian Institute for Cybersecurity (Mahdavifar et al., 2020)',
    size: '11,598 apps, 11,518 after cleaning; 455 count features; adware, banking, SMS malware, riskware, benign',
    explanation: 'Top API/system calls from the XGBoost model (TreeSHAP contributions)',
    metricNames: ['Accuracy', 'Benign precision', 'Benign recall', 'Macro-F1'],
    results: [
      { key: 'logistic_regression', values: [0.9523, 0.8382, 0.8585, 0.9099] },
      { key: 'xgboost', values: [0.9795, 0.9315, 0.9315, 0.961] },
      { key: 'random_forest', values: [0.9806, 0.9434, 0.9311, 0.9421] },
    ],
  },
  {
    id: 'pe',
    title: 'Windows PE malware',
    task: 'Binary classification: benign or malware',
    input: '1,000 binary flags for imported Windows API functions, read statically from the .exe (never run)',
    dataset: 'Top-1000 PE Imports dataset, IEEE DataPort (Oliveira, 2019)',
    size: '47,580 records, 7,754 after removing duplicates and label conflicts (84% malware)',
    explanation: 'Top imported functions from the XGBoost model (TreeSHAP contributions)',
    metricNames: ['Accuracy', 'Benign precision', 'Benign recall', 'Macro-F1'],
    results: [
      { key: 'logistic_regression', values: [0.9171, 0.7, 0.8445, 0.8576] },
      { key: 'xgboost', values: [0.9497, 0.9324, 0.7399, 0.8979] },
      { key: 'random_forest', values: [0.9325, 0.7919, 0.7855, 0.8743] },
    ],
    note: 'The deployed PE model can be retrained with backend/scripts/train_pe_model.py, so its live metrics may differ from these report figures.',
  },
];

// Fallback when /api/health cannot be reached (mirrors backend/app/config.py)
export const DEFAULT_ENSEMBLES = {
  email: { distilbert: 0.6, tfidf_lr: 0.4 },
  sms: { distilbert: 0.5, tfidf_svm: 0.5 },
  android: { xgboost: 0.5, random_forest: 0.5 },
  pe: { xgboost: 1.0 },
};
export const PE_MALWARE_THRESHOLD = 0.7;
// Below this trust (0-1) a scan is flagged for human review (CONFIDENCE_THRESHOLD in backend/app/config.py)
export const REVIEW_THRESHOLD = 0.85;
