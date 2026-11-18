const {deepStrictEqual} = require('node:assert/strict');
const test = require('node:test');
const {throws} = require('node:assert/strict');

const {lookupInvoiceResponse} = require('./../fixtures');
const {subscribeToInvoice} = require('./../../../');
const {subscriptionEvents} = require('./../macros');

const events = ['end', 'error', 'invoice_updated', 'status'];
const id = Buffer.alloc(32).toString('hex');
const listenerFailure = {data: [503, 'ListenerFailure'], event: 'error'};
const makeData = overrides => {
  const data = lookupInvoiceResponse({});

  // An invoice only has a settle index once its settlement is final
  data.settle_index = '0';

  Object.keys(overrides).forEach(k => data[k] = overrides[k]);

  return data;
};
const makeLnd = stream => ({
  invoices: {subscribeSingleInvoice: () => stream},
});
const makeUpdate = overrides => {
  const data = {
    id,
    chain_address: undefined,
    cltv_delta: 1,
    confirmed_at: undefined,
    confirmed_index: undefined,
    confirming: 0,
    confirming_mtokens: '0',
    created_at: '1970-01-01T00:00:01.000Z',
    description: '',
    description_hash: undefined,
    expires_at: '1970-01-01T00:00:02.000Z',
    features: [],
    held: 0,
    held_mtokens: '0',
    index: 1,
    is_canceled: true,
    is_confirmed: false,
    is_confirming: undefined,
    is_held: undefined,
    is_private: false,
    is_push: undefined,
    is_secret_revealed: undefined,
    mtokens: '1000',
    payment: undefined,
    payments: [],
    received: 0,
    received_mtokens: '0',
    request: 'request',
    secret: Buffer.alloc(32).toString('hex'),
    tokens: 1,
  };

  Object.keys(overrides).forEach(k => data[k] = overrides[k]);

  return {data, event: 'invoice_updated'};
};

const tests = [
  {
    args: {},
    description: 'An id is required to subscribe to an invoice',
    error: 'ExpectedIdOfInvoiceToSubscribeTo',
  },
  {
    args: {id: 'id'},
    description: 'A hex id is required to subscribe to an invoice',
    error: 'ExpectedIdOfInvoiceToSubscribeTo',
  },
  {
    args: {id},
    description: 'LND is required to subscribe to an invoice',
    error: 'ExpectedInvoiceLndToSubscribeToSingleInvoice',
  },
  {
    args: {id, lnd: makeLnd({})},
    description: 'A subscription that can be canceled is required',
    error: 'ExpectedCancelMethodOnSingleInvoiceSubscriptionStream',
  },
  {
    args: {id},
    description: 'Removing the last invoice listener cancels the stream',
    expected: {cancels: ['cancel'], events: [{data: undefined, event: 'end'}]},
    removing: ['error', 'invoice_updated'],
    stream: [['end']],
  },
  {
    args: {id},
    description: 'Errors are returned',
    expected: {events: [{data: 'err', event: 'error'}]},
    stream: [['error', 'err']],
  },
  {
    args: {id},
    description: 'Stream errors are ignored without an error listener',
    expected: {events: []},
    listening: ['invoice_updated'],
    stream: [['error', 'err']],
  },
  {
    args: {id},
    description: 'Invoice data is expected',
    expected: {
      events: [
        {data: [503, 'ExpectedInvoiceCreationDateInResponse'], event: 'error'},
      ],
    },
    stream: [['data', {}]],
  },
  {
    args: {id},
    description: 'Invoice update emitted',
    expected: {events: [makeUpdate({})]},
    stream: [['data', makeData({})]],
  },
  {
    args: {id},
    description: 'A paid invoice is held, then confirming, then confirmed',
    expected: {
      events: [
        makeUpdate({is_canceled: undefined, is_held: true}),
        makeUpdate({
          is_canceled: undefined,
          is_confirming: true,
          is_secret_revealed: true,
        }),
        makeUpdate({
          confirmed_at: '1970-01-01T00:00:01.000Z',
          confirmed_index: 1,
          is_canceled: undefined,
          is_confirmed: true,
          is_secret_revealed: true,
        }),
      ],
    },
    stream: [
      ['data', makeData({state: 'ACCEPTED'})],
      ['data', makeData({preimage_released: true, state: 'PENDING_SETTLE'})],
      ['data', makeData({
        preimage_released: true,
        settle_index: '1',
        state: 'SETTLED',
      })],
    ],
  },
  {
    args: {id},
    description: 'A confirming invoice that fails to collect is canceled',
    expected: {
      events: [
        makeUpdate({
          is_canceled: undefined,
          is_confirming: true,
          is_secret_revealed: true,
        }),
        makeUpdate({is_secret_revealed: true}),
      ],
    },
    stream: [
      ['data', makeData({preimage_released: true, state: 'PENDING_SETTLE'})],
      ['data', makeData({preimage_released: true})],
    ],
  },
  {
    args: {id},
    description: 'A throwing listener is reported without ending the stream',
    expected: {
      events: [
        makeUpdate({}),
        listenerFailure,
        makeUpdate({}),
        listenerFailure,
      ],
    },
    stream: [['data', makeData({})], ['data', makeData({})]],
    throwing: ['invoice_updated'],
  },
  {
    args: {id},
    description: 'Status and end events are relayed',
    expected: {
      events: [
        {data: 'status', event: 'status'},
        {data: undefined, event: 'end'},
      ],
    },
    stream: [['status', 'status'], ['end']],
  },
];

tests.forEach(({args, description, error, expected, ...scenario}) => {
  return test(description, async () => {
    if (!!error) {
      throws(() => subscribeToInvoice(args), new Error(error), 'Got error');

      return;
    }

    const got = await subscriptionEvents({
      events,
      ...scenario,
      subscribe: stream => subscribeToInvoice({...args, lnd: makeLnd(stream)}),
    });

    deepStrictEqual(got, {cancels: [], ...expected}, 'Got expected events');

    return;
  });
});
