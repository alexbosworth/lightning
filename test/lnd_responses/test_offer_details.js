const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');
const {throws} = require('node:assert').strict;

const {offerDetails} = require('./../../lnd_responses');

const bitcoin = '6fe28c0ab6f1b372c1a6a246ae63f74f931e8365e15a089c68d6190000' +
  '000000';
const regtest = '06226e46111a0b59caaf126043eb5bbf28c34f3a5e332a1fc7b2b73cf1' +
  '88910f';

// The RPC leaves out fields that are not set only when they are optional
const makeArgs = overrides => ({
  chains: [],
  currency: '',
  description: '',
  features: Buffer.alloc(0),
  issuer: '',
  offer_hash: Buffer.alloc(32, 1),
  offer_issuer_id: Buffer.alloc(0),
  offer_paths: [],
  ...overrides,
});

const makeExpected = overrides => ({
  amount: undefined,
  chains: [bitcoin],
  currency: undefined,
  description: undefined,
  expires_at: undefined,
  features: [],
  id: '01'.repeat(32),
  issuer: undefined,
  issuer_id: undefined,
  max_quantity: undefined,
  mtokens: undefined,
  paths: undefined,
  ...overrides,
});

const tests = [
  {
    args: undefined,
    description: 'A decoded offer is required',
    error: 'ExpectedDecodedOfferToDeriveOfferDetails',
  },
  {
    args: makeArgs({absolute_expiry: '8640000000001'}),
    description: 'An expiry that is past the last date is not supported',
    error: 'ExpectedExpiryWithinDateRangeToDeriveOfferDetails',
  },
  {
    args: makeArgs({chains: undefined}),
    description: 'Chains are required',
    error: 'ExpectedChainsArrayToDeriveOfferDetails',
  },
  {
    args: makeArgs({features: undefined}),
    description: 'Feature bits are required',
    error: 'ExpectedFeatureBitsToDeriveOfferDetails',
  },
  {
    args: makeArgs({offer_hash: undefined}),
    description: 'An offer hash is required',
    error: 'ExpectedOfferHashToDeriveOfferDetails',
  },
  {
    args: makeArgs({offer_hash: Buffer.alloc(0)}),
    description: 'An empty offer hash is not an offer hash',
    error: 'ExpectedOfferHashToDeriveOfferDetails',
  },
  {
    args: makeArgs({offer_issuer_id: undefined}),
    description: 'Issuer id bytes are required',
    error: 'ExpectedIssuerIdToDeriveOfferDetails',
  },
  {
    args: makeArgs({offer_paths: undefined}),
    description: 'Offer paths are required',
    error: 'ExpectedOfferPathsArrayToDeriveOfferDetails',
  },
  {
    args: makeArgs({offer_paths: [undefined]}),
    description: 'Valid offer paths are required',
    error: 'ExpectedRpcBlindedPathToDerivePath',
  },
  {
    args: makeArgs({quantity_max: '9007199254740992'}),
    description: 'A max quantity that is not a safe number is not supported',
    error: 'ExpectedSafeMaxQuantityToDeriveOfferDetails',
  },
  {
    args: makeArgs({}),
    description: 'An offer with nothing set is a bitcoin offer',
    expected: makeExpected({}),
  },
  {
    args: makeArgs({
      absolute_expiry: '4102444800',
      amount: '1001',
      chains: [regtest],
      description: 'description',
      features: Buffer.from(`08${'00'.repeat(12)}`, 'hex'),
      issuer: 'issuer',
      offer_issuer_id: Buffer.alloc(33, 2),
      offer_paths: [{
        blinded_hops: [{
          blinded_node: Buffer.alloc(33, 3),
          encrypted_data: Buffer.alloc(1, 4),
        }],
        blinding_point: Buffer.alloc(33, 5),
        introduction_node: Buffer.alloc(33, 2),
      }],
      quantity_max: '5',
    }),
    description: 'All of the offer details are derived',
    expected: makeExpected({
      chains: [regtest],
      description: 'description',
      expires_at: '2100-01-01T00:00:00.000Z',
      features: [{bit: 99, is_required: false, type: undefined}],
      issuer: 'issuer',
      issuer_id: '02'.repeat(33),
      max_quantity: 5,
      mtokens: '1001',
      paths: [{
        hops: [{encrypted_data: '04', relay_key: '03'.repeat(33)}],
        introduction_edge: undefined,
        introduction_node: '02'.repeat(33),
        key: '05'.repeat(33),
      }],
    }),
  },
  {
    args: makeArgs({amount: '500', currency: 'USD'}),
    description: 'An amount in a currency is not in millitokens',
    expected: makeExpected({amount: '500', currency: 'USD'}),
  },
  {
    args: makeArgs({quantity_max: '0'}),
    description: 'A max quantity of zero means there is no limit',
    expected: makeExpected({max_quantity: Number.MAX_SAFE_INTEGER}),
  },
  {
    args: makeArgs({quantity_max: '1'}),
    description: 'A max quantity of one is not the same as no quantity',
    expected: makeExpected({max_quantity: 1}),
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, () => {
    if (!!error) {
      throws(() => offerDetails(args), new Error(error), 'Got expected error');

      return;
    }

    deepStrictEqual(offerDetails(args), expected, 'Got expected details');

    return;
  });
});
