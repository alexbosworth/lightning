const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');
const {throws} = require('node:assert').strict;

const {paymentAmounts} = require('./../../bolt00');

const makeExpected = overrides => ({
  max_fee: undefined,
  max_fee_mtokens: undefined,
  max_path_mtokens: undefined,
  mtokens: undefined,
  tokens: undefined,
  ...overrides,
});

const tests = [
  {
    args: {},
    description: 'An amount to send is required',
    error: 'ExpectedAmountFromRequestOrMillitokensOrTokens',
  },
  {
    args: {max_fee_mtokens: 0},
    description: 'Max fee mtokens must be specified as a string',
    error: 'ExpectedMaxFeeMtokensValueAsString',
  },
  {
    args: {max_fee: '1000.5000', tokens: 1},
    description: 'A max fee string is expected to be a whole number',
    error: 'ExpectedValidMaxFeeToPay',
  },
  {
    args: {max_fee_mtokens: '1000.5000', tokens: 1},
    description: 'Max fee mtokens are expected to be a whole number',
    error: 'ExpectedValidMaxFeeToPay',
  },
  {
    args: {max_fee_mtokens: '9223372036854775808', tokens: 1},
    description: 'Max fee mtokens are expected to fit in the LND request',
    error: 'ExpectedValidMaxFeeToPay',
  },
  {
    args: {max_path_mtokens: '1000.5000', tokens: 1},
    description: 'Max path mtokens are expected to be a whole number',
    error: 'ExpectedValidMaxPathAmountToPay',
  },
  {
    args: {mtokens: '1000.5000'},
    description: 'Mtokens are expected to be a whole number',
    error: 'ExpectedValidAmountToPay',
  },
  {
    args: {mtokens: '9223372036854775808'},
    description: 'Mtokens are expected to fit in the LND request',
    error: 'ExpectedValidAmountToPay',
  },
  {
    args: {tokens: '1000.5000'},
    description: 'A tokens string is expected to be a whole number',
    error: 'ExpectedValidAmountToPay',
  },
  {
    args: {tokens: 9007199254740992},
    description: 'Tokens are expected to be a safe number',
    error: 'ExpectedValidAmountToPay',
  },
  {
    args: {max_fee: 1, max_fee_mtokens: '2', tokens: 1},
    description: 'Max fee mtokens cannot contradict max fee',
    error: 'UnexpectedDifferingMaxFeeAndMaxFeeMtokens',
  },
  {
    args: {mtokens: '2', tokens: 1},
    description: 'Mtokens cannot contradict tokens',
    error: 'UnexpectedDifferingMtokensAndTokens',
  },
  {
    args: {max_fee: 1, max_fee_mtokens: '1000', tokens: 1},
    description: 'Max fee mtokens can be the same as max fee',
    expected: {max_fee: 1, tokens: 1},
  },
  {
    args: {max_fee: 1, tokens: 1},
    description: 'Can just set max fee by itself',
    expected: {max_fee: 1, tokens: 1},
  },
  {
    args: {max_fee_mtokens: '2', tokens: 1},
    description: 'Can just set max fee mtokens by itself',
    expected: {max_fee_mtokens: '2', tokens: 1},
  },
  {
    args: {tokens: 1},
    description: 'Not specifying a max fee results in unlimited fee',
    expected: {max_fee: Number.MAX_SAFE_INTEGER, tokens: 1},
  },
  {
    args: {mtokens: '1000', tokens: 1},
    description: 'Setting mtokens and tokens results in set tokens',
    expected: {max_fee: Number.MAX_SAFE_INTEGER, tokens: 1},
  },
  {
    args: {mtokens: '1000'},
    description: 'Mtokens can be set by itself',
    expected: {max_fee: Number.MAX_SAFE_INTEGER, mtokens: '1000'},
  },
  {
    args: {request: 'request'},
    description: 'A request can be set instead of tokens',
    expected: {max_fee: Number.MAX_SAFE_INTEGER},
  },
  {
    args: {mtokens: '1', request: 'request'},
    description: 'Request mtokens can be overridden',
    expected: {max_fee: Number.MAX_SAFE_INTEGER, mtokens: '1'},
  },
  {
    args: {max_fee: 1.5, tokens: 1.5},
    description: 'A number can have a fraction, as it is rounded down',
    expected: {max_fee: 1.5, tokens: 1.5},
  },
  {
    args: {
      max_fee_mtokens: '9223372036854775807',
      max_path_mtokens: '18446744073709551615',
      mtokens: '9223372036854775807',
    },
    description: 'The largest mtokens that LND can get are used',
    expected: {
      max_fee_mtokens: '9223372036854775807',
      max_path_mtokens: '18446744073709551615',
      mtokens: '9223372036854775807',
    },
  },
  {
    args: {max_fee: Infinity, tokens: 9007199254740991},
    description: 'The largest tokens are used and a max fee can have no limit',
    expected: {max_fee: Infinity, tokens: 9007199254740991},
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, (t, end) => {
    if (!!error) {
      throws(() => paymentAmounts(args), new Error(error), 'Got expected err');

      return end();
    }

    deepStrictEqual(paymentAmounts(args), makeExpected(expected), 'Got it');

    return end();
  });
});
