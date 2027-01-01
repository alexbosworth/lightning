const {deepStrictEqual} = require('node:assert').strict;
const {rejects} = require('node:assert').strict;
const {status} = require('@grpc/grpc-js');
const test = require('node:test');

const {decodeOffer} = require('./../../../');

const chain = '06226e46111a0b59caaf126043eb5bbf28c34f3a5e332a1fc7b2b73cf188' +
  '910f';

// The description in the mock response is the offer that was sent to LND
const makeLnd = ({err, res}) => ({
  invoices: {
    decodeOffer: ({offer}, cbk) => {
      const response = {
        amount: '1000',
        chains: [chain],
        currency: '',
        description: offer,
        features: Buffer.alloc(0),
        issuer: '',
        offer_hash: Buffer.alloc(32, 1),
        offer_issuer_id: Buffer.alloc(33, 2),
        offer_paths: [],
      };

      return cbk(err, res !== undefined ? res : response);
    },
  },
});

const makeArgs = overrides => {
  const args = {lnd: makeLnd({}), offer: 'offer'};

  Object.keys(overrides).forEach(k => args[k] = overrides[k]);

  return args;
};

const invalidError = {
  code: status.INVALID_ARGUMENT,
  details: 'decode offer: bech32: invalid character',
};

const tests = [
  {
    args: makeArgs({lnd: undefined}),
    description: 'LND is required to decode an offer',
    error: [400, 'ExpectedAuthenticatedLndToDecodeOffer'],
  },
  {
    args: makeArgs({offer: undefined}),
    description: 'An offer is required to decode an offer',
    error: [400, 'ExpectedEncodedOfferToDecode'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        err: {
          code: status.UNIMPLEMENTED,
          details: 'unknown method DecodeOffer for service ' +
            'invoicesrpc.Invoices',
        },
      }),
    }),
    description: 'An LND that does not have the method is not supported',
    error: [501, 'DecodeOfferMethodNotSupported'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        err: {
          code: status.INVALID_ARGUMENT,
          details: 'decode offer: validate: offer has expired',
        },
      }),
    }),
    description: 'LND does not decode an expired offer',
    error: [400, 'ExpectedUnexpiredOfferToDecode'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        err: {
          code: status.INVALID_ARGUMENT,
          details: 'decode offer: validate: offer does not support our chain',
        },
      }),
    }),
    description: 'LND does not decode an offer for a different chain',
    error: [400, 'ExpectedOfferForLndChainToDecode'],
  },
  {
    args: makeArgs({lnd: makeLnd({err: invalidError})}),
    description: 'LND does not decode an invalid offer',
    error: [400, 'ExpectedValidOfferToDecode', {err: invalidError}],
  },
  {
    args: makeArgs({lnd: makeLnd({err: 'err'})}),
    description: 'LND errors are passed back',
    error: [503, 'UnexpectedDecodeOfferError', {err: 'err'}],
  },
  {
    args: makeArgs({lnd: makeLnd({res: null})}),
    description: 'A response is expected',
    error: [503, 'ExpectedResponseToDecodeOfferRequest'],
  },
  {
    args: makeArgs({lnd: makeLnd({res: {}})}),
    description: 'A valid response is expected',
    error: [503, 'ExpectedChainsArrayToDeriveOfferDetails'],
  },
  {
    args: makeArgs({}),
    description: 'An offer is decoded',
    expected: {
      amount: undefined,
      chains: [chain],
      currency: undefined,
      description: 'offer',
      expires_at: undefined,
      features: [],
      id: '01'.repeat(32),
      issuer: undefined,
      issuer_id: '02'.repeat(33),
      max_quantity: undefined,
      mtokens: '1000',
      paths: undefined,
    },
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(() => decodeOffer(args), error, 'Got expected error');

      return;
    }

    deepStrictEqual(await decodeOffer(args), expected, 'Got expected offer');

    return;
  });
});
