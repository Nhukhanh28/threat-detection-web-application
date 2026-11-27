import test from 'node:test';
import assert from 'node:assert/strict';
import { highlightEvidence } from '../src/lib/messageHighlights.js';

test('highlights exact evidence from the matching email field', () => {
  const indicators = [
    { kind: 'credential_request', title: 'Verify account details', evidence: 'Verify your credentials', location: 'body' },
    { kind: 'urgency', title: 'The message creates urgency', evidence: 'within the next 2 hours', location: 'body' },
    { kind: 'link', title: 'A web link is included', evidence: 'https://example.com/login', location: 'body' },
  ];

  const segments = highlightEvidence(
    'Verify your credentials at https://example.com/login within the next 2 hours.',
    indicators,
    'body',
  );

  assert.deepEqual(
    segments.filter((segment) => segment.indicator).map((segment) => segment.text),
    ['Verify your credentials', 'https://example.com/login', 'within the next 2 hours'],
  );
  assert.equal(
    segments.map((segment) => segment.text).join(''),
    'Verify your credentials at https://example.com/login within the next 2 hours.',
  );
});

test('does not highlight evidence belonging to a different field', () => {
  const segments = highlightEvidence(
    'Your account will close.',
    [{ kind: 'account_threat', evidence: 'account will close', location: 'subject' }],
    'body',
  );

  assert.equal(segments.some((segment) => segment.indicator), false);
});
