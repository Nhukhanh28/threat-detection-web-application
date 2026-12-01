// Pure helpers for the File (PE / Android) result view and its charts.
// No React here, so they can be unit tested with node --test.
import { PE_MALWARE_THRESHOLD, REVIEW_THRESHOLD } from '../data/modelCatalog.js';

// Family names returned by the Android multi-class model (label_encoder.pkl)
const FAMILY_NAMES = {
  sms_malware: 'SMS malware',
  banking_malware: 'Banking malware',
  adware: 'Adware',
  riskware: 'Riskware',
  benign: 'Benign',
};

export function familyName(key) {
  if (FAMILY_NAMES[key]) return FAMILY_NAMES[key];
  const text = String(key ?? 'Unknown').replaceAll('_', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Family probabilities as rows, most likely first
export function familyRows(probabilities) {
  if (!probabilities || typeof probabilities !== 'object') return [];
  return Object.entries(probabilities)
    .filter(([, value]) => Number.isFinite(value))
    .map(([key, value]) => ({ key, name: familyName(key), value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
}

// The ensemble calls a file malware at this threat probability: PE uses a stricter cut-off
export function decisionThreshold(channel) {
  return channel === 'pe' ? PE_MALWARE_THRESHOLD : 0.5;
}

// One row per ensemble member, plus the weighted result the verdict is based on
export function voteRows(result) {
  const models = Array.isArray(result?.models) ? result.models : [];
  const rows = models
    .filter((model) => Number.isFinite(model?.threat_score))
    .map((model) => ({
      key: model.key,
      name: model.name ?? model.key,
      weight: Number.isFinite(model.weight) ? model.weight : null,
      vote: model.label,
      threat: model.threat_score,
      isEnsemble: false,
    }));
  const harmful = Number.isFinite(result?.threat_score) ? result.threat_score : null;
  if (rows.length > 1 && harmful != null) {
    rows.push({
      key: 'ensemble',
      name: 'Weighted ensemble',
      weight: 1,
      vote: result.candidate_label ?? result.label,
      threat: harmful,
      isEnsemble: true,
    });
  }
  return rows;
}

// What kind of upload this was and how the backend read it (matches routers/malware.py)
export function fileDescription(channel, fileName) {
  const extension = String(fileName ?? '').split('.').pop().toLowerCase();
  if (extension === 'exe') {
    return {
      type: 'Windows executable (.exe)',
      how: "The backend read the imported Windows API functions from the file's import table and scored them with the PE model.",
    };
  }
  if (channel === 'android') {
    return {
      type: 'Android feature data (CSV/JSON)',
      how: "The feature names matched the Android model's API-call and permission features, so the Android model scored them.",
    };
  }
  if (channel === 'pe') {
    return {
      type: 'Windows PE feature data (CSV/JSON)',
      how: "The feature names matched the PE model's imported-function features, so the PE model scored them.",
    };
  }
  return { type: 'File', how: 'Not available' };
}

// Feature names the model does not know. The backend drops them; model features that
// were not supplied count as 0 (services/malware_service.py _vectorise).
export function unknownSummary(names, max = 8) {
  const list = Array.isArray(names) ? names.filter(Boolean).map(String) : [];
  return { total: list.length, shown: list.slice(0, max), hidden: Math.max(0, list.length - max) };
}

function percent(value) {
  return `${(value * 100).toFixed(1)}%`;
}

// Why a file result needs a person to check it, in plain words (null when it does not)
export function reviewReason(result) {
  if (result?.action_status !== 'FLAGGED_FOR_HUMAN_REVIEW' && result?.label !== 'uncertain') return null;
  const leaning = result.candidate_label ?? result.label;
  const confidence = Number.isFinite(result.confidence) ? ` (${percent(result.confidence)} confident)` : '';
  const trust = Number.isFinite(result.trust_score) ? `${result.trust_score}/100` : 'not available';
  const needed = Math.round(REVIEW_THRESHOLD * 100);
  const disagree = result.models_agree === false ? ' The models also disagree with each other.' : '';
  const who = Array.isArray(result.models) && result.models.length === 1 ? 'The model' : 'The models';
  return `${who} leaned ${leaning}${confidence}, but the trust score of ${trust} is below the ${needed} needed for an automatic decision, so this file is flagged for a person to check.${disagree}`;
}
