const {deepStrictEqual} = require('node:assert').strict;
const {rejects} = require('node:assert').strict;
const test = require('node:test');

const {getOffers} = require('./../../../');

const hash = index => Buffer.alloc(32, index);
const indexes = (from, to) => [...Array(to + 1).keys()].slice(from + 1);

// LND lists the offers after an index, up to a max that is sent as a uint32
const makeLnd = ({count, err, res}) => ({
  invoices: {
    listOffers: (args, cbk) => {
      const after = args.index_offset || 0;
      const max = args.num_max_offers >>> 0;

      const page = indexes(after, count || 0).slice(0, max);

      const offers = page.map(index => ({
        creation_date: '1',
        disabled: false,
        index: index.toString(),
        offer: 'offer',
        offer_hash: hash(index),
      }));

      return cbk(err, res !== undefined ? res : {offers});
    },
  },
});

const makeArgs = overrides => {
  const args = {lnd: makeLnd({count: 3})};

  Object.keys(overrides).forEach(k => args[k] = overrides[k]);

  return args;
};

const makeExpected = ({from, next, to}) => ({
  next,
  offers: indexes(from, to).map(index => ({
    index,
    created_at: '1970-01-01T00:00:01.000Z',
    id: hash(index).toString('hex'),
    is_disabled: false,
    offer: 'offer',
  })),
});

const tests = [
  {
    args: makeArgs({limit: 1, token: 'token'}),
    description: 'A limit and a paging token cannot be passed together',
    error: [400, 'UnexpectedLimitWhenPagingOffersWithToken'],
  },
  {
    args: makeArgs({limit: -1}),
    description: 'A limit is expected to be positive',
    error: [400, 'ExpectedPositiveLimitToGetOffers'],
  },
  {
    args: makeArgs({limit: 1.5}),
    description: 'A limit is expected to be a whole number',
    error: [400, 'ExpectedPositiveLimitToGetOffers'],
  },
  {
    args: makeArgs({lnd: undefined}),
    description: 'LND is required to get offers',
    error: [400, 'ExpectedAuthenticatedLndToGetOffers'],
  },
  {
    args: makeArgs({token: 'token'}),
    description: 'A paging token is expected to be readable',
    error: [400, 'ExpectedValidPagingTokenToGetOffers'],
  },
  {
    args: makeArgs({token: '{"offset":1}'}),
    description: 'A paging token is expected to have a limit',
    error: [
      400,
      'ExpectedValidPagingTokenToGetOffers',
      {err: new Error('ExpectedLimitAndOffsetInPagingToken')},
    ],
  },
  {
    args: makeArgs({token: '{"limit":1}'}),
    description: 'A paging token is expected to have an offset',
    error: [
      400,
      'ExpectedValidPagingTokenToGetOffers',
      {err: new Error('ExpectedLimitAndOffsetInPagingToken')},
    ],
  },
  {
    args: makeArgs({token: '{"limit":1,"offset":-1}'}),
    description: 'A paging token is expected to not have a negative offset',
    error: [
      400,
      'ExpectedValidPagingTokenToGetOffers',
      {err: new Error('ExpectedLimitAndOffsetInPagingToken')},
    ],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        err: {
          details: 'unknown method ListOffers for service ' +
            'invoicesrpc.Invoices',
        },
      }),
    }),
    description: 'An LND that does not have the method is not supported',
    error: [501, 'ListOffersMethodNotSupported'],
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
    args: makeArgs({lnd: makeLnd({err: 'err'})}),
    description: 'LND errors are passed back',
    error: [503, 'UnexpectedGetOffersError', {err: 'err'}],
  },
  {
    args: makeArgs({lnd: makeLnd({res: null})}),
    description: 'A response is expected',
    error: [503, 'ExpectedArrayOfOffersInGetOffersResponse'],
  },
  {
    args: makeArgs({lnd: makeLnd({res: {}})}),
    description: 'A response is expected to have offers',
    error: [503, 'ExpectedArrayOfOffersInGetOffersResponse'],
  },
  {
    args: makeArgs({lnd: makeLnd({res: {offers: [{}]}})}),
    description: 'Offers are expected to have details',
    error: [503, 'ExpectedCreationDateToDeriveOffer'],
  },
  {
    args: makeArgs({lnd: makeLnd({count: 0})}),
    description: 'There can be no offers',
    expected: makeExpected({from: 0, to: 0}),
  },
  {
    args: makeArgs({limit: 2}),
    description: 'A limited page has a token for the next page',
    expected: makeExpected({from: 0, next: '{"limit":2,"offset":2}', to: 2}),
  },
  {
    args: makeArgs({token: '{"limit":2,"offset":2}'}),
    description: 'A token gets the next page',
    expected: makeExpected({from: 2, to: 3}),
  },
  {
    args: makeArgs({token: '{"limit":3,"offset":0}'}),
    description: 'A token can be for the first page',
    expected: makeExpected({from: 0, to: 3}),
  },
  {
    args: makeArgs({limit: 3}),
    description: 'A full page that is the last page has no next page',
    expected: makeExpected({from: 0, to: 3}),
  },
  {
    args: makeArgs({lnd: makeLnd({count: 101})}),
    description: 'A page has a default limit',
    expected: makeExpected({
      from: 0,
      next: '{"limit":100,"offset":100}',
      to: 100,
    }),
  },
  {
    args: makeArgs({
      limit: Number.MAX_SAFE_INTEGER,
      lnd: makeLnd({count: 101}),
    }),
    description: 'A limit can be larger than LND can get',
    expected: makeExpected({from: 0, to: 101}),
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(() => getOffers(args), error, 'Got expected error');

      return;
    }

    deepStrictEqual(await getOffers(args), expected, 'Got expected offers');

    return;
  });
});
