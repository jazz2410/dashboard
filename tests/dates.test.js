import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFinishDate } from '../src/lib/dates.js';

test('converts dd/mm/yyyy input to ISO storage and preserves optional dates', () => {
  assert.equal(parseFinishDate('15/01/2027'), '2027-01-15');
  assert.equal(parseFinishDate(' 29/02/2028 '), '2028-02-29');
  assert.equal(parseFinishDate(''), null);
  assert.equal(parseFinishDate('  '), null);
});

test('rejects invalid dates and ambiguous formats with a clear format hint', () => {
  for (const value of ['31/02/2027', '29/02/2027', '29/02/1900', '00/12/2027', '15/13/2027', '01/01/0000', '2027-01-15', '1/2/2027', null]) {
    assert.throws(() => parseFinishDate(value), /dd\/mm\/yyyy/);
  }
});

test('formats stored dates as zero-padded dd/mm/yyyy without time-zone conversion', async () => {
  const {formatFinishDate} = await import('../src/lib/dates.js');
  assert.equal(typeof formatFinishDate, 'function');
  assert.equal(formatFinishDate('2027-01-15'), '15/01/2027');
  assert.equal(formatFinishDate('0001-01-01'), '01/01/0001');
  assert.equal(formatFinishDate(null), '');
});
