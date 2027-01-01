const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');
const {throws} = require('node:assert').strict;

const {rpcOfferAsOffer} = require('./../../lnd_responses');

const makeArgs = overrides => ({
  creation_date: '1',
  disabled: false,
  index: '1',
  offer: 'offer',
  offer_hash: Buffer.alloc(32, 1),
  ...overrides,
});

const makeExpected = overrides => ({
  created_at: '1970-01-01T00:00:01.000Z',
  id: '01'.repeat(32),
  index: 1,
  is_disabled: false,
  offer: 'offer',
  ...overrides,
});

const tests = [
  {
    args: undefined,
    description: 'An RPC offer is required',
    error: 'ExpectedRpcOfferToDeriveOffer',
  },
  {
    args: makeArgs({creation_date: undefined}),
    description: 'A creation date is required',
    error: 'ExpectedCreationDateToDeriveOffer',
  },
  {
    args: makeArgs({disabled: undefined}),
    description: 'A disabled status is required',
    error: 'ExpectedDisabledStatusToDeriveOffer',
  },
  {
    args: makeArgs({index: undefined}),
    description: 'An index is required',
    error: 'ExpectedOfferIndexToDeriveOffer',
  },
  {
    args: makeArgs({offer: undefined}),
    description: 'An encoded offer is required',
    error: 'ExpectedEncodedOfferToDeriveOffer',
  },
  {
    args: makeArgs({offer_hash: undefined}),
    description: 'An offer hash is required',
    error: 'ExpectedOfferHashToDeriveOffer',
  },
  {
    args: makeArgs({offer_hash: Buffer.alloc(0)}),
    description: 'An empty offer hash is not an offer hash',
    error: 'ExpectedOfferHashToDeriveOffer',
  },
  {
    args: makeArgs({}),
    description: 'An offer is derived',
    expected: makeExpected({}),
  },
  {
    args: makeArgs({disabled: true}),
    description: 'A disabled offer is derived',
    expected: makeExpected({is_disabled: true}),
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, () => {
    if (!!error) {
      throws(() => rpcOfferAsOffer(args), new Error(error), 'Got error');

      return;
    }

    deepStrictEqual(rpcOfferAsOffer(args), expected, 'Got offer');

    return;
  });
});
