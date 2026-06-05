const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const { param } = require('../dist/params');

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
