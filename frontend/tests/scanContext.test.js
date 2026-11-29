import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findLinkHosts, recommendedAction } from '../src/lib/scanContext.js';

describe('scan message context', () => {
  it('extracts destination hosts without treating email addresses as links', () => {
    const input = {
      subject: 'Delivery update',
      body: 'Pay at https://www.example.com/fee. Contact support@example.org.',
    };

    assert.deepEqual(findLinkHosts(input, 'email'), ['example.com']);
  });

  it('finds bare domains in messages', () => {
    const input = { message: 'Pay at parcel.example/fee, not support@example.org.' };

    assert.deepEqual(findLinkHosts(input, 'sms'), ['parcel.example']);
  });

  it('gives specific high-risk advice for a delivery-fee SMS link', () => {
    const input = { message: 'Pay a delivery fee at https://parcel.example/fee' };
    const links = findLinkHosts(input, 'sms');

    assert.match(recommendedAction({ channel: 'sms' }, input, links, 'high'), /Do not open the link or pay the fee/);
    assert.match(recommendedAction({ channel: 'sms' }, input, links, 'high'), /carrier’s official app/);
  });

  it('varies delivery-fee advice for moderate risk and when no link is present', () => {
    const linked = { message: 'A parcel delivery fee is due at parcel.example/fee' };
    const noLink = { message: 'A parcel delivery fee is due' };

    assert.match(recommendedAction({ channel: 'sms' }, linked, findLinkHosts(linked, 'sms'), 'moderate'), /Do not open the link or pay yet/);
    assert.match(recommendedAction({ channel: 'sms' }, noLink, [], 'high'), /Do not pay the fee/);
  });
});
