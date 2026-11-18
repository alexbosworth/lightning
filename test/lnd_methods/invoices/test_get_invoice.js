const {deepStrictEqual} = require('node:assert').strict;
const {rejects} = require('node:assert').strict;
const test = require('node:test');

const {getInvoice} = require('./../../../');
const {lookupInvoiceResponse} = require('./../fixtures');

const id = Buffer.alloc(32).toString('hex');

const makeExpected = overrides => {
  const invoice = {
    id,
    chain_address: undefined,
    cltv_delta: 1,
    confirmed_at: undefined,
    confirmed_index: 1,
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

  Object.keys(overrides).forEach(key => invoice[key] = overrides[key]);

  return invoice;
};

const makeLnd = overrides => {
  const invoice = lookupInvoiceResponse({});

  Object.keys(overrides).forEach(key => invoice[key] = overrides[key]);

  return {default: {lookupInvoice: ({}, cbk) => cbk(null, invoice)}};
};

const tests = [
  {
    args: {},
    description: 'An id of an invoice to get is required',
    error: [400, 'ExpectedIdToGetInvoiceDetails'],
  },
  {
    args: {id: 'foo'},
    description: 'A hex id of an invoice to get is required',
    error: [400, 'ExpectedIdToGetInvoiceDetails'],
  },
  {
    args: {id},
    description: 'LND is required',
    error: [400, 'ExpectedLndToGetInvoiceDetails'],
  },
  {
    args: {id, lnd: {default: {lookupInvoice: ({}, cbk) => cbk('err')}}},
    description: 'Errors are passed back',
    error: [503, 'UnexpectedLookupInvoiceErr', {err: 'err'}],
  },
  {
    args: {id, lnd: {default: {lookupInvoice: ({}, cbk) => cbk(null, {})}}},
    description: 'Errors are passed back',
    error: [503, 'ExpectedInvoiceCreationDateInResponse'],
  },
  {
    args: {id, lnd: makeLnd({})},
    description: 'Invoice is returned',
    expected: makeExpected({}),
  },
  {
    args: {
      id,
      lnd: makeLnd({preimage_released: true, state: 'PENDING_SETTLE'}),
    },
    description: 'An invoice that revealed its secret is confirming',
    expected: makeExpected({
      is_canceled: undefined,
      is_confirming: true,
      is_secret_revealed: true,
    }),
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(getInvoice(args), error, 'Got expected err');

      return;
    }

    deepStrictEqual(await getInvoice(args), expected, 'Got invoice');

    return;
  });
});
