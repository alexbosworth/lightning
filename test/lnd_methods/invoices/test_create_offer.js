const {deepStrictEqual} = require('node:assert').strict;
const {rejects} = require('node:assert').strict;
const test = require('node:test');

const {createOffer} = require('./../../../');

const hash = Buffer.alloc(32, 1);
const key = Buffer.alloc(33, 2);

// The offer in the mock response is the request, to show it in the result
const makeLnd = ({err, res}) => ({
  invoices: {
    createOffer: (request, cbk) => {
      const response = {offer: request, offer_hash: hash};

      return cbk(err, res !== undefined ? res : response);
    },
  },
});

const makeArgs = overrides => {
  const args = {
    description: 'description',
    lnd: makeLnd({}),
    tokens: 1,
  };

  Object.keys(overrides).forEach(k => args[k] = overrides[k]);

  return args;
};

const makeExpected = overrides => {
  const request = {
    absolute_expiry: undefined,
    amount_msat: '1000',
    blinded_path_config: {
      max_num_paths: undefined,
      min_num_real_hops: undefined,
      node_omission_list: [],
      num_hops: undefined,
    },
    description: 'description',
    public_node_id: false,
    quantity_max: undefined,
  };

  Object.keys(overrides).forEach(k => request[k] = overrides[k]);

  return {id: hash.toString('hex'), offer: request};
};

const tests = [
  {
    args: makeArgs({blinded_path_avoid: key.toString('hex')}),
    description: 'Public keys to avoid are expected in an array',
    error: [400, 'ExpectedPublicKeysToAvoidToCreateOffer'],
  },
  {
    args: makeArgs({blinded_path_avoid: [key.toString('hex'), 'key']}),
    description: 'Every key to avoid is expected to be a public key',
    error: [400, 'ExpectedPublicKeysToAvoidToCreateOffer'],
  },
  {
    args: makeArgs({blinded_path_hops: -1}),
    description: 'A count of path hops cannot be negative',
    error: [400, 'ExpectedValidBlindedPathOptionsToCreateOffer'],
  },
  {
    args: makeArgs({blinded_path_min_real_hops: 1.5}),
    description: 'A count of real hops is expected to be a whole number',
    error: [400, 'ExpectedValidBlindedPathOptionsToCreateOffer'],
  },
  {
    args: makeArgs({blinded_paths_max: 4294967296}),
    description: 'A max paths count is expected to fit in the LND request',
    error: [400, 'ExpectedValidBlindedPathOptionsToCreateOffer'],
  },
  {
    args: makeArgs({expires_at: new Date(0).toISOString()}),
    description: 'An expiry of zero is a past date, not a lack of an expiry',
    error: [400, 'ExpectedFutureOfferExpiry'],
  },
  {
    args: makeArgs({expires_at: 'expires_at'}),
    description: 'An expiry is expected to be a date',
    error: [400, 'ExpectedFutureOfferExpiry'],
  },
  {
    args: makeArgs({blinded_path_avoid: [], is_public_key_revealed: true}),
    description: 'Keys to avoid are not expected with a revealed public key',
    error: [400, 'UnexpectedBlindedPathOptionsForPublicKeyOffer'],
  },
  {
    args: makeArgs({blinded_path_hops: 0, is_public_key_revealed: true}),
    description: 'Path hops are not expected with a revealed public key',
    error: [400, 'UnexpectedBlindedPathOptionsForPublicKeyOffer'],
  },
  {
    args: makeArgs({
      blinded_path_min_real_hops: 1,
      is_public_key_revealed: true,
    }),
    description: 'Real hops are not expected with a revealed public key',
    error: [400, 'UnexpectedBlindedPathOptionsForPublicKeyOffer'],
  },
  {
    args: makeArgs({blinded_paths_max: 1, is_public_key_revealed: true}),
    description: 'A path max is not expected with a revealed public key',
    error: [400, 'UnexpectedBlindedPathOptionsForPublicKeyOffer'],
  },
  {
    args: makeArgs({lnd: undefined}),
    description: 'LND is required to create an offer',
    error: [400, 'ExpectedAuthenticatedLndToCreateOffer'],
  },
  {
    args: makeArgs({max_quantity: 0}),
    description: 'A max quantity is expected to be positive',
    error: [400, 'ExpectedPositiveMaxQuantityToCreateOffer'],
  },
  {
    args: makeArgs({max_quantity: 1.5}),
    description: 'A max quantity is expected to be a whole number',
    error: [400, 'ExpectedPositiveMaxQuantityToCreateOffer'],
  },
  {
    args: makeArgs({mtokens: '1'}),
    description: 'Millitokens and tokens must agree',
    error: [400, 'ExpectedEqualValuesForTokensAndMtokens'],
  },
  {
    args: makeArgs({tokens: 'tokens'}),
    description: 'Tokens are expected to be a number',
    error: [400, 'ExpectedEitherTokensNumberOrMtokensStringForAmountValue'],
  },
  {
    args: makeArgs({tokens: -1}),
    description: 'A negative amount is not a valid amount',
    error: [400, 'ExpectedValidAmountToCreateOffer'],
  },
  {
    args: makeArgs({mtokens: '', tokens: undefined}),
    description: 'Empty millitokens do not mean there is no amount',
    error: [400, 'ExpectedValidAmountToCreateOffer'],
  },
  {
    args: makeArgs({mtokens: NaN, tokens: undefined}),
    description: 'Millitokens cannot be not a number',
    error: [400, 'ExpectedValidAmountToCreateOffer'],
  },
  {
    args: makeArgs({tokens: ''}),
    description: 'Empty tokens do not mean there is no amount',
    error: [400, 'ExpectedValidAmountToCreateOffer'],
  },
  {
    args: makeArgs({mtokens: 'mtokens', tokens: undefined}),
    description: 'Millitokens are expected to be a number string',
    error: [400, 'ExpectedValidAmountToCreateOffer'],
  },
  {
    args: makeArgs({mtokens: '18446744073709551616', tokens: undefined}),
    description: 'Millitokens are expected to fit in the LND request',
    error: [400, 'ExpectedValidAmountToCreateOffer'],
  },
  {
    args: makeArgs({tokens: 1e25}),
    description: 'Tokens are expected to fit in the LND request',
    error: [400, 'ExpectedValidAmountToCreateOffer'],
  },
  {
    args: makeArgs({description: undefined}),
    description: 'An amount requires a description',
    error: [400, 'ExpectedDescriptionToCreateOfferWithAmount'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        err: {
          details: 'unknown method CreateOffer for service ' +
            'invoicesrpc.Invoices',
        },
      }),
    }),
    description: 'An LND that does not have the method is not supported',
    error: [501, 'CreateOfferMethodNotSupported'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        err: {
          details: 'BOLT 12 offers are disabled: start lnd with ' +
            '--protocol.bolt12-offers and --db.use-native-sql',
        },
      }),
    }),
    description: 'LND is expected to have offers enabled',
    error: [501, 'Bolt12OffersNotEnabled'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        err: {details: 'absolute expiry is not in the future'},
      }),
    }),
    description: 'An expiry can be past by the time LND makes the offer',
    error: [400, 'ExpectedFutureOfferExpiry'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        err: {details: 'invalid offer path config: details'},
      }),
    }),
    description: 'LND checks that it can use the path options',
    error: [
      400,
      'ExpectedValidBlindedPathOptionsToCreateOffer',
      {err: {details: 'invalid offer path config: details'}},
    ],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        err: {details: 'persist offer: offer already exists'},
      }),
    }),
    description: 'The same offer cannot be created twice',
    error: [409, 'OfferAlreadyExists'],
  },
  {
    args: makeArgs({lnd: makeLnd({err: 'err'})}),
    description: 'LND errors are passed back',
    error: [503, 'UnexpectedCreateOfferError', {err: 'err'}],
  },
  {
    args: makeArgs({lnd: makeLnd({res: null})}),
    description: 'A response is expected',
    error: [503, 'ExpectedResponseToCreateOfferRequest'],
  },
  {
    args: makeArgs({lnd: makeLnd({res: {offer: '', offer_hash: hash}})}),
    description: 'An encoded offer is expected in the response',
    error: [503, 'ExpectedEncodedOfferInCreateOfferResponse'],
  },
  {
    args: makeArgs({lnd: makeLnd({res: {offer: 'offer'}})}),
    description: 'An offer hash is expected in the response',
    error: [503, 'ExpectedOfferHashInCreateOfferResponse'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({res: {offer: 'offer', offer_hash: Buffer.alloc(0)}}),
    }),
    description: 'An empty offer hash is not an offer hash',
    error: [503, 'ExpectedOfferHashInCreateOfferResponse'],
  },
  {
    args: makeArgs({}),
    description: 'An offer is created',
    expected: makeExpected({}),
  },
  {
    args: {lnd: makeLnd({})},
    description: 'The payer chooses the amount of an offer with no amount',
    expected: makeExpected({amount_msat: undefined, description: undefined}),
  },
  {
    args: makeArgs({description: undefined, tokens: 0}),
    description: 'An amount of zero does not require a description',
    expected: makeExpected({amount_msat: '0', description: undefined}),
  },
  {
    args: makeArgs({
      blinded_path_avoid: [key.toString('hex')],
      blinded_path_hops: 3,
      blinded_path_min_real_hops: 2,
      blinded_paths_max: 1,
      expires_at: '2100-01-01T00:00:00.999Z',
      max_quantity: 2,
      mtokens: '1001',
      tokens: undefined,
    }),
    description: 'An offer is created with every blinded path option',
    expected: makeExpected({
      absolute_expiry: 4102444800,
      amount_msat: '1001',
      blinded_path_config: {
        max_num_paths: 1,
        min_num_real_hops: 2,
        node_omission_list: [key],
        num_hops: 3,
      },
      quantity_max: 2,
    }),
  },
  {
    args: makeArgs({
      blinded_path_hops: 0,
      blinded_path_min_real_hops: 0,
      blinded_paths_max: 0,
    }),
    description: 'Path options of zero are passed along for LND to check',
    expected: makeExpected({
      blinded_path_config: {
        max_num_paths: 0,
        min_num_real_hops: 0,
        node_omission_list: [],
        num_hops: 0,
      },
    }),
  },
  {
    args: makeArgs({
      blinded_path_hops: 4294967295,
      blinded_path_min_real_hops: 4294967295,
      blinded_paths_max: 4294967295,
      mtokens: '18446744073709551615',
      tokens: undefined,
    }),
    description: 'The largest numbers that LND can get are passed along',
    expected: makeExpected({
      amount_msat: '18446744073709551615',
      blinded_path_config: {
        max_num_paths: 4294967295,
        min_num_real_hops: 4294967295,
        node_omission_list: [],
        num_hops: 4294967295,
      },
    }),
  },
  {
    args: makeArgs({is_public_key_revealed: true}),
    description: 'An offer that reveals the public key has no path options',
    expected: makeExpected({
      blinded_path_config: undefined,
      public_node_id: true,
    }),
  },
  {
    args: makeArgs({max_quantity: 1}),
    description: 'A max quantity of one is the same as no max quantity',
    expected: makeExpected({}),
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(() => createOffer(args), error, 'Got expected error');

      return;
    }

    deepStrictEqual(await createOffer(args), expected, 'Got expected result');

    return;
  });
});
