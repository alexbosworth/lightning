const {deepStrictEqual} = require('node:assert').strict;
const {rejects} = require('node:assert').strict;
const test = require('node:test');

const {disableOffer} = require('./../../../');

const hash = Buffer.alloc(32, 1);

// LND only has the offer that has the hash
const makeLnd = ({err}) => ({
  invoices: {
    disableOffer: (args, cbk) => {
      if (!hash.equals(args.offer_hash)) {
        return cbk({details: 'offer not found'});
      }

      return cbk(err, {});
    },
  },
});

const makeArgs = overrides => {
  const args = {id: hash.toString('hex'), lnd: makeLnd({})};

  Object.keys(overrides).forEach(k => args[k] = overrides[k]);

  return args;
};

const tests = [
  {
    args: makeArgs({id: undefined}),
    description: 'An offer id is required to disable an offer',
    error: [400, 'ExpectedOfferIdToDisableOffer'],
  },
  {
    args: makeArgs({id: '01'}),
    description: 'An offer id is expected to be a hash',
    error: [400, 'ExpectedOfferIdToDisableOffer'],
  },
  {
    args: makeArgs({lnd: undefined}),
    description: 'LND is required to disable an offer',
    error: [400, 'ExpectedAuthenticatedLndToDisableOffer'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        err: {
          details: 'unknown method DisableOffer for service ' +
            'invoicesrpc.Invoices',
        },
      }),
    }),
    description: 'An LND that does not have the method is not supported',
    error: [501, 'DisableOfferMethodNotSupported'],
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
    args: makeArgs({id: Buffer.alloc(32, 2).toString('hex')}),
    description: 'An offer that LND does not have is not found',
    error: [404, 'OfferToDisableNotFound'],
  },
  {
    args: makeArgs({lnd: makeLnd({err: 'err'})}),
    description: 'LND errors are passed back',
    error: [503, 'UnexpectedDisableOfferError', {err: 'err'}],
  },
  {
    args: makeArgs({}),
    description: 'An offer is disabled',
    expected: undefined,
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(() => disableOffer(args), error, 'Got expected error');

      return;
    }

    deepStrictEqual(await disableOffer(args), expected, 'Offer is disabled');

    return;
  });
});
