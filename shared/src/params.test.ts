import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { param } from './params';

describe('param', () => {
  it('returns string as-is', () => {
    assert.equal(param('abc'), 'abc');
  });

  it('returns first element of array', () => {
    assert.equal(param(['a', 'b']), 'a');
  });

  it('returns empty string for undefined', () => {
    assert.equal(param(undefined), '');
  });
});
