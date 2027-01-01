const {strictEqual} = require('node:assert').strict;
const test = require('node:test');

const {isOutpoint} = require('./../../lnd_requests');

const id = Buffer.alloc(32).toString('hex');

const tests = [
  {
    args: undefined,
    description: 'An input is required',
    expected: false,
  },
  {
    args: {transaction_vout: 0},
    description: 'A transaction id is required',
    expected: false,
  },
  {
    args: {transaction_id: `${id}0`, transaction_vout: 0},
    description: 'A transaction id cannot be too long',
    expected: false,
  },
  {
    args: {transaction_id: id.slice(1), transaction_vout: 0},
    description: 'A transaction id cannot be too short',
    expected: false,
  },
  {
    args: {transaction_id: id.replace(/^0/, 'g'), transaction_vout: 0},
    description: 'A transaction id is expected to be hex',
    expected: false,
  },
  {
    args: {transaction_id: id},
    description: 'An output index is required',
    expected: false,
  },
  {
    args: {transaction_id: id, transaction_vout: -1},
    description: 'An output index cannot be negative',
    expected: false,
  },
  {
    args: {transaction_id: id, transaction_vout: 1.5},
    description: 'An output index cannot have a fraction',
    expected: false,
  },
  {
    args: {transaction_id: id, transaction_vout: 4294967296},
    description: 'An output index cannot be over a uint32',
    expected: false,
  },
  {
    args: {transaction_id: id, transaction_vout: 0},
    description: 'The first output is an outpoint',
    expected: true,
  },
  {
    args: {transaction_id: id, transaction_vout: 4294967295},
    description: 'An output index can be the largest uint32',
    expected: true,
  },
];

tests.forEach(({args, description, expected}) => {
  return test(description, () => {
    strictEqual(isOutpoint(args), expected, 'Got expected result');

    return;
  });
});
