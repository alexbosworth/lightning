const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');

const {feeRateAsTokensPerKw} = require('./../../lnd_requests');

const tests = [
  {
    args: {},
    description: 'No fee rate returns no per kw rate',
    expected: {},
  },
  {
    args: {mtokens_per_vbyte: 5000},
    description: 'A millitokens rate on a whole per kw rate is exact',
    expected: {tokens_per_kw: 1250},
  },
  {
    args: {mtokens_per_vbyte: 5001},
    description: 'A millitokens rate is rounded up to whole tokens per kw',
    expected: {tokens_per_kw: 1251},
  },
  {
    args: {mtokens_per_vbyte: 5000, tokens_per_vbyte: 9},
    description: 'A millitokens rate takes precedence over a tokens rate',
    expected: {tokens_per_kw: 1250},
  },
  {
    args: {tokens_per_vbyte: 5},
    description: 'A whole tokens rate is converted to tokens per kw',
    expected: {tokens_per_kw: 1250},
  },
  {
    args: {tokens_per_vbyte: 5.001},
    description: 'A fractional tokens rate is rounded up to tokens per kw',
    expected: {tokens_per_kw: 1251},
  },
  {
    args: {tokens_per_vbyte: 8.028},
    description: 'A rate that is whole per kw is not lifted by float noise',
    expected: {tokens_per_kw: 2007},
  },
];

tests.forEach(({args, description, expected}) => {
  return test(description, () => {
    deepStrictEqual(feeRateAsTokensPerKw(args), expected, 'Got rate');

    return;
  });
});
