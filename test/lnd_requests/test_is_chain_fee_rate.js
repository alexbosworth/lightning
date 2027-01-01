const {strictEqual} = require('node:assert').strict;
const test = require('node:test');

const {isChainFeeRate} = require('./../../lnd_requests');

const tests = [
  {
    args: undefined,
    description: 'There does not have to be a rate',
    expected: true,
  },
  {
    args: 0,
    description: 'A zero rate is no rate',
    expected: true,
  },
  {
    args: 0.5,
    description: 'A rate cannot be below one',
    expected: false,
  },
  {
    args: 1,
    description: 'A rate can be one',
    expected: true,
  },
  {
    args: 1.5,
    description: 'A rate can have a fraction',
    expected: true,
  },
  {
    args: '12.345678901',
    description: 'A string of a rate cannot have a fraction',
    expected: false,
  },
];

tests.forEach(({args, description, expected}) => {
  return test(description, () => {
    strictEqual(isChainFeeRate(args), expected, 'Got expected result');

    return;
  });
});
