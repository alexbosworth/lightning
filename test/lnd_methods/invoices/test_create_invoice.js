const {deepStrictEqual} = require('node:assert').strict;
const {rejects} = require('node:assert').strict;
const test = require('node:test');

const {createInvoice} = require('./../../../');

const request = 'lnbc1pvjluezpp5qqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqypqdpl2pkx2ctnv5sxxmmwwd5kgetjypeh2ursdae8g6twvus8g6rfwvs8qun0dfjkxaq8rkx3yf5tcsyz3d73gafnh3cax9rn449d9p5uxz9ezhhypd0elx87sjle52x86fux2ypatgddc6k63n7erqz25le42c4u4ecky03ylcqca784w';

const makeLnd = ({err, res}) => {
  const response = {
    payment_addr: Buffer.alloc(0),
    payment_request: request,
    r_hash: Buffer.alloc(32),
  };

  return {
    default: {
      addInvoice: ({}, cbk) => cbk(err, res !== undefined ? res : response),
      lookupInvoice: ({}, cbk) => cbk(null, {
        creation_date: '1',
        description_hash: Buffer.alloc(0),
        expiry: '1',
        features: {},
        htlcs: [],
        memo: 'memo',
        payment_addr: Buffer.alloc(0),
        payment_request: request,
        r_hash: Buffer.alloc(32),
        r_preimage: Buffer.alloc(32),
        settled: false,
        value: 1,
      }),
      newAddress: ({}, cbk) => cbk(null, {address: 'address'}),
    },
  };
};

const makeArgs = override => {
  const args = {
    cltv_delta: 1,
    description: 'description',
    description_hash: Buffer.alloc(32).toString('hex'),
    expires_at: new Date(Date.now() + 1e8).toISOString(),
    is_fallback_included: true,
    is_fallback_nested: true,
    is_including_private_channels: true,
    lnd: makeLnd({}),
    secret: Buffer.alloc(32).toString('hex'),
    tokens: 1,
  };

  Object.keys(override).forEach(key => args[key] = override[key]);

  return args;
};

const makeUnexpectedLnd = () => ({
  default: {
    addInvoice: () => { throw new Error('UnexpectedAddInvoice'); },
    newAddress: () => { throw new Error('UnexpectedNewAddress'); },
  },
});

// The value that is sent to LND is the error, to show it in the result
const makeValueLnd = () => ({
  default: {
    addInvoice: ({value_msat}, cbk) => cbk(value_msat),
    newAddress: ({}, cbk) => cbk(null, {address: 'address'}),
  },
});

const tests = [
  {
    args: makeArgs({expires_at: new Date().toISOString()}),
    description: 'A future date is expected for expires at',
    error: [400, 'ExpectedFutureDateForInvoiceExpiration'],
  },
  {
    args: makeArgs({secret: 'secret'}),
    description: 'A hex secret is expected',
    error: [400, 'ExpectedHexSecretForNewInvoice'],
  },
  {
    args: makeArgs({lnd: undefined}),
    description: 'LND is required to create invoice',
    error: [400, 'ExpectedLndToCreateNewInvoice'],
  },
  {
    args: makeArgs({mtokens: '1'}),
    description: 'Millitokens and tokens must agree',
    error: [400, 'ExpectedEqualValuesForTokensAndMtokens'],
  },
  {
    args: makeArgs({
      is_fallback_included: true,
      lnd: makeUnexpectedLnd(),
      mtokens: undefined,
      tokens: 'tokens',
    }),
    description: 'Tokens are validated before any address or invoice is made',
    error: [400, 'ExpectedEitherTokensNumberOrMtokensStringForAmountValue'],
  },
  {
    args: makeArgs({
      lnd: makeUnexpectedLnd(),
      mtokens: '9223372036854775808',
      tokens: undefined,
    }),
    description: 'Millitokens are expected to fit in the LND request',
    error: [400, 'ExpectedValidAmountToCreateInvoice'],
  },
  {
    args: makeArgs({tokens: 1e25}),
    description: 'Tokens are expected to fit in the LND request',
    error: [400, 'ExpectedValidAmountToCreateInvoice'],
  },
  {
    args: makeArgs({tokens: -1}),
    description: 'A negative amount is not a valid amount',
    error: [400, 'ExpectedValidAmountToCreateInvoice'],
  },
  {
    args: makeArgs({mtokens: '1.5', tokens: undefined}),
    description: 'Millitokens are expected to be a whole number',
    error: [400, 'ExpectedValidAmountToCreateInvoice'],
  },
  {
    args: makeArgs({
      lnd: makeValueLnd(),
      mtokens: '9223372036854775807',
      tokens: undefined,
    }),
    description: 'The largest amount that LND can get is sent to LND',
    error: [503, 'AddInvoiceError', {err: '9223372036854775807'}],
  },
  {
    args: makeArgs({routes: 'routes'}),
    description: 'Routes must be an array',
    error: [400, 'ExpectedArrayOfHopHintPathsForRoutes'],
  },
  {
    args: makeArgs({lnd: makeLnd({err: 'err'})}),
    description: 'LND errors are passed back',
    error: [503, 'AddInvoiceError', {err: 'err'}],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        err: {details: 'invoice with payment hash already exists'},
      }),
    }),
    description: 'Invoices cannot be created with an existing hash',
    error: [409, 'InvoiceWithGivenHashAlreadyExists'],
  },
  {
    args: makeArgs({lnd: makeLnd({res: {}})}),
    description: 'A payment address is expected in the response',
    error: [503, 'ExpectedPaymentAddressInCreateInvoiceResponse'],
  },
  {
    args: makeArgs({lnd: makeLnd({res: {payment_addr: Buffer.alloc(0)}})}),
    description: 'A payment request is expected in the response',
    error: [503, 'ExpectedPaymentRequestForCreatedInvoice'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        res: {payment_addr: Buffer.alloc(0), payment_request: 'request'},
      }),
    }),
    description: 'A valid payment request is expected in the response',
    error: [503, 'ExpectedValidPaymentRequestForInvoice'],
  },
  {
    args: makeArgs({}),
    description: 'An invoice is created',
    expected: {
      request,
      chain_address: 'address',
      created_at: '1970-01-01T00:00:01.000Z',
      description: 'description',
      id: '0001020304050607080900010203040506070809000102030405060708090102',
      mtokens: '0',
      payment: undefined,
      secret: Buffer.alloc(32).toString('hex'),
      tokens: 0,
    },
  },
  {
    args: makeArgs({
      cltv_delta: undefined,
      expires_at: undefined,
      secret: undefined,
      is_fallback_included: false,
      tokens: undefined,
    }),
    description: 'An invoice is created with no on-chain fallback',
    expected: {
      request,
      chain_address: undefined,
      created_at: '1970-01-01T00:00:01.000Z',
      description: 'description',
      id: '0001020304050607080900010203040506070809000102030405060708090102',
      mtokens: '0',
      payment: undefined,
      secret: Buffer.alloc(32).toString('hex'),
      tokens: 0,
    },
  },
  {
    args: makeArgs({
      routes: [[
        {public_key: Buffer.alloc(33, 1).toString('hex')},
        {
          base_fee_mtokens: '1',
          channel: '66051x263430x1800',
          cltv_delta: 3,
          fee_rate: 20,
          public_key: Buffer.alloc(33, 2).toString('hex'),
        },
      ]],
    }),
    description: 'An invoice is created with route hints',
    expected: {
      request,
      chain_address: 'address',
      created_at: '1970-01-01T00:00:01.000Z',
      description: 'description',
      id: '0001020304050607080900010203040506070809000102030405060708090102',
      mtokens: '0',
      payment: undefined,
      secret: Buffer.alloc(32).toString('hex'),
      tokens: 0,
    },
  },
  {
    args: makeArgs({
      description_hash: undefined,
      description: undefined,
      secret: undefined,
      is_fallback_nested: false,
    }),
    description: 'An invoice is created without a nested on-chain address',
    expected: {
      request,
      chain_address: 'address',
      created_at: '1970-01-01T00:00:01.000Z',
      description: undefined,
      id: '0001020304050607080900010203040506070809000102030405060708090102',
      mtokens: '0',
      payment: undefined,
      secret: Buffer.alloc(32).toString('hex'),
      tokens: 0,
    },
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(() => createInvoice(args), error, 'Got error');
    } else {
      deepStrictEqual(await createInvoice(args), expected, 'Got result');
    }

    return;
  });
});
