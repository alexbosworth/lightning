const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');
const {throws} = require('node:assert').strict;

const {rpcInvoiceAsInvoice} = require('./../../lnd_responses');

const makeExpected = overrides => {
  const expected = {
    chain_address: 'address',
    cltv_delta: 1,
    confirmed_at: undefined,
    confirmed_index: 1,
    confirming: 0,
    confirming_mtokens: '0',
    created_at: '1970-01-01T00:00:01.000Z',
    description: 'memo',
    description_hash: Buffer.alloc(32).toString('hex'),
    expires_at: '1970-01-01T00:00:02.000Z',
    features: [{
      bit: 1,
      is_known: true,
      is_required: false,
      type: 'data_loss_protection',
    }],
    held: 0,
    held_mtokens: '0',
    id: Buffer.alloc(32).toString('hex'),
    index: 1,
    is_canceled: undefined,
    is_confirmed: false,
    is_confirming: undefined,
    is_held: undefined,
    is_private: true,
    is_push: true,
    is_secret_revealed: undefined,
    mtokens: '1000',
    payment: undefined,
    payments: [makePayment({})],
    received: 0,
    received_mtokens: '0',
    request: 'request',
    secret: '0000000000000000000000000000000000000000000000000000000000000000',
    tokens: 1,
  };

  Object.keys(overrides || {}).forEach(key => expected[key] = overrides[key]);

  return expected;
};

const makeHtlc = overrides => {
  const htlc = {
    accept_height: 1,
    accept_time: '1',
    amt_msat: '1',
    chan_id: '1',
    custom_records: {'1': Buffer.alloc(32)},
    expiry_height: 1,
    htlc_index: '1',
    mpp_total_amt_msat: '1',
    resolve_time: '1',
    state: 'STATE',
  };

  Object.keys(overrides).forEach(key => htlc[key] = overrides[key]);

  return htlc;
};

const makeInput = overrides => {
  const response = {
    add_index: '1',
    amt_paid_msat: '1000',
    amt_paid_sat: 1,
    cltv_expiry: '1',
    creation_date: '1',
    description_hash: Buffer.alloc(32),
    expiry: '1',
    fallback_addr: 'address',
    features: {
      '1': {
        is_known: true,
        is_required: false,
        name: 'name',
      },
    },
    htlcs: [{
      accept_height: 1,
      accept_time: '1',
      amt_msat: '1',
      chan_id: '1',
      custom_records: {'1': Buffer.alloc(32)},
      expiry_height: 1,
      htlc_index: '1',
      mpp_total_amt_msat: '1',
      resolve_time: '1',
      state: 'STATE',
    }],
    is_keysend: true,
    memo: 'memo',
    payment_addr: Buffer.alloc(0),
    payment_request: 'request',
    private: true,
    r_hash: Buffer.alloc(32),
    r_preimage: Buffer.alloc(32),
    route_hints: [{
      hop_hints: [{
        chan_id: '1',
        cltv_expiry_delta: 1,
        fee_base_msat: 1,
        fee_proportional_millionths: 1,
        node_id: Buffer.alloc(33).toString('hex'),
      }],
    }],
    settle_date: '1',
    settle_index: '1',
    state: 'STATE',
    value: '1',
    value_msat: '1000',
  };

  Object.keys(overrides || {}).forEach(key => response[key] = overrides[key]);

  return response;
};

const makePayment = overrides => {
  const payment = {
    canceled_at: undefined,
    confirmed_at: undefined,
    created_at: '1970-01-01T00:00:01.000Z',
    created_height: 1,
    in_channel: '0x0x1',
    is_canceled: false,
    is_confirmed: false,
    is_confirming: false,
    is_held: false,
    is_secret_revealed: false,
    messages: [{type: '49', value: Buffer.alloc(32).toString('hex')}],
    mtokens: '1',
    pending_index: undefined,
    timeout: 1,
    tokens: 0,
    total_mtokens: '1',
  };

  Object.keys(overrides).forEach(key => payment[key] = overrides[key]);

  return payment;
};

const tests = [
  {
    description: 'RPC invoice is expected',
    error: 'ExpectedResponseWhenLookingUpInvoice',
  },
  {
    args: makeInput({creation_date: undefined}),
    description: 'The creation date is expected',
    error: 'ExpectedInvoiceCreationDateInResponse',
  },
  {
    args: makeInput({description_hash: undefined}),
    description: 'The description hash is expected',
    error: 'ExpectedDescriptionHashInGetInvoiceResposne',
  },
  {
    args: makeInput({expiry: undefined}),
    description: 'The expiry is expected',
    error: 'ExpectedExpirySecondsInGetInvoiceResponse',
  },
  {
    args: makeInput({features: undefined}),
    description: 'The invoice features are expected',
    error: 'ExpectedFeaturesInLookupInvoiceResponse',
  },
  {
    args: makeInput({htlcs: undefined}),
    description: 'Invoice htlcs are expected',
    error: 'ExpectedArrayOfResponseHtlcs',
  },
  {
    args: makeInput({htlcs: [{
      accept_height: 1,
      accept_time: '1',
      amt_msat: '1',
      chan_id: '1',
      custom_records: {'1': Buffer.alloc(32)},
      expiry_height: 0,
      htlc_index: '1',
      mpp_total_amt_msat: '1',
      resolve_time: '1',
      state: 'STATE',
    }]}),
    description: 'Valid invoice htlcs are expected',
    error: 'ExpectedHtlcExpiryHeightInResponseHtlc',
  },
  {
    args: makeInput({is_keysend: undefined, payment_request: undefined}),
    description: 'Keysend state is expected',
    error: 'ExpectedPaymentRequestForInvoice',
  },
  {
    args: makeInput({memo: undefined}),
    description: 'RPC invoice is expected to have a memo',
    error: 'ExpectedMemoInLookupInvoiceResponse',
  },
  {
    args: makeInput({payment_addr: undefined}),
    description: 'RPC invoice is expected to have a payment identifier',
    error: 'ExpectedPaymentAddressBufferInRpcInvoiceMessage',
  },
  {
    args: makeInput({r_hash: undefined}),
    description: 'Payment hash is expected',
    error: 'ExpectedPreimageHashInLookupInvoiceResponse',
  },
  {
    args: makeInput({r_hash: undefined}),
    description: 'Payment hash is expected',
    error: 'ExpectedPreimageHashInLookupInvoiceResponse',
  },
  {
    args: makeInput({r_preimage: undefined}),
    description: 'Preimage is expected',
    error: 'ExpectedPreimageInLookupInvoiceResponse',
  },
  {
    args: makeInput({value: undefined}),
    description: 'Value is expected',
    error: 'ExpectedTokensValueInLookupInvoiceResponse',
  },
  {
    args: makeInput({}),
    description: 'RPC invoice is mapped to invoice',
    expected: makeExpected({}),
  },
  {
    args: makeInput({
      amt_paid_msat: '2501',
      amt_paid_sat: '2',
      htlcs: [],
      state: 'SETTLED',
    }),
    description: 'A settled invoice without HTLCs keeps its paid amount',
    expected: makeExpected({
      confirmed_at: '1970-01-01T00:00:01.000Z',
      is_confirmed: true,
      payments: [],
      received: 2,
      received_mtokens: '2501',
    }),
  },
  {
    args: makeInput({
      is_amp: true,
      is_keysend: false,
      payment_request: undefined,
      state: 'SETTLED',
    }),
    description: 'AMP invoice mapped to invoice',
    expected: makeExpected({
      confirmed_at: '1970-01-01T00:00:01.000Z',
      is_confirmed: true,
      received: 1,
      received_mtokens: '1000',
      request: undefined,
    }),
  },
  {
    args: makeInput({
      amp_invoice_state: {
        '00': {
          amt_paid_msat: '1000',
          settle_index: '2',
          settle_time: '2',
          state: 'SETTLED',
        },
        '01': {
          amt_paid_msat: '1000',
          settle_index: '3',
          settle_time: '3',
          state: 'SETTLED',
        },
        '02': {
          amt_paid_msat: '0',
          settle_index: '0',
          settle_time: '0',
          state: 'ACCEPTED',
        },
      },
      is_amp: true,
      is_keysend: false,
      settle_date: '0',
      settle_index: '0',
      state: 'SETTLED',
    }),
    description: 'AMP invoice settled by set takes the newest set settlement',
    expected: makeExpected({
      confirmed_at: '1970-01-01T00:00:03.000Z',
      confirmed_index: 3,
      is_confirmed: true,
      is_push: undefined,
      received: 1,
      received_mtokens: '1000',
    }),
  },
  {
    args: makeInput({
      is_amp: true,
      is_keysend: false,
      settle_date: '0',
      settle_index: '0',
      state: 'SETTLED',
    }),
    description: 'A settled invoice without a settle date has no confirmed at',
    expected: makeExpected({
      confirmed_at: undefined,
      confirmed_index: undefined,
      is_confirmed: true,
      is_push: undefined,
      received: 1,
      received_mtokens: '1000',
    }),
  },
  {
    args: makeInput({
      payment_request: undefined,
      state: 'SETTLED',
      value_msat: '0',
    }),
    description: 'Unsettled zero RPC invoice mapped to invoice',
    expected: makeExpected({
      confirmed_at: '1970-01-01T00:00:01.000Z',
      is_confirmed: true,
      request: undefined,
    }),
  },
  {
    args: makeInput({payment_addr: Buffer.alloc(32)}),
    description: 'Empty payment address is not returned as a pay addr',
    expected: makeExpected({}),
  },
  {
    args: makeInput({
      bolt12_detail: {offer_hash: Buffer.alloc(32)},
      is_keysend: false,
      payment_request: '',
    }),
    description: 'A BOLT 12 invoice has no payment request',
    expected: makeExpected({is_push: undefined, request: undefined}),
  },
  {
    args: makeInput({is_keysend: false}),
    description: 'Non keysend is not push',
    expected: makeExpected({is_push: undefined}),
  },
  {
    args: makeInput({payment_addr: Buffer.alloc(32, 1)}),
    description: 'Pay addr is returned as a payment id',
    expected: makeExpected({
      payment: '0101010101010101010101010101010101010101010101010101010101010101',
    }),
  },
  {
    args: makeInput({
      fallback_addr: '',
      description_hash: Buffer.alloc(0),
      is_amp: true,
      is_keysend: false,
      payment_request: '',
      settle_index: '0',
    }),
    description: 'Values are undefined',
    expected: makeExpected({
      chain_address: undefined,
      confirmed_index: undefined,
      description_hash: undefined,
      received: 1,
      received_mtokens: '1000',
      request: undefined,
    }),
  },
  {
    args: makeInput({
      htlcs: [
        {
          accept_height: 1,
          accept_time: '1',
          amt_msat: '1',
          chan_id: '1',
          custom_records: {'1': Buffer.alloc(32)},
          expiry_height: 1,
          htlc_index: '1',
          mpp_total_amt_msat: '1',
          resolve_time: '1',
          state: 'STATE',
        },
        {
          accept_height: 0,
          accept_time: '0',
          amt_msat: '1',
          chan_id: '1',
          custom_records: {'1': Buffer.alloc(32)},
          expiry_height: 1,
          htlc_index: '1',
          mpp_total_amt_msat: '1',
          resolve_time: '1',
          state: 'STATE',
        },
      ],
    }),
    description: 'HTLCs that were not accepted are ignored',
    expected: makeExpected({}),
  },
  {
    args: makeInput({
      amt_paid_msat: '0',
      amt_paid_sat: '0',
      htlcs: [makeHtlc({
        amt_msat: '1100',
        mpp_total_amt_msat: '2000',
        resolve_time: '0',
        state: 'ACCEPTED',
      })],
      settle_date: '0',
      settle_index: '0',
      state: 'OPEN',
      value: '2',
      value_msat: '2000',
    }),
    description: 'A partial payment on an open invoice has no held total',
    expected: makeExpected({
      confirmed_index: undefined,
      mtokens: '2000',
      payments: [makePayment({
        is_held: true,
        mtokens: '1100',
        pending_index: 1,
        tokens: 1,
        total_mtokens: '2000',
      })],
      tokens: 2,
    }),
  },
  {
    args: makeInput({
      amt_paid_msat: '1101',
      amt_paid_sat: '1',
      htlcs: [
        makeHtlc({amt_msat: '600', resolve_time: '0', state: 'ACCEPTED'}),
        makeHtlc({
          amt_msat: '501',
          htlc_index: '2',
          resolve_time: '0',
          state: 'ACCEPTED',
        }),
      ],
      settle_index: '0',
      state: 'ACCEPTED',
    }),
    description: 'Accepted payments contribute only to the held amount',
    expected: makeExpected({
      confirmed_index: undefined,
      held: 1,
      held_mtokens: '1101',
      is_held: true,
      payments: [
        makePayment({is_held: true, mtokens: '600', pending_index: 1}),
        makePayment({is_held: true, mtokens: '501', pending_index: 2}),
      ],
    }),
  },
  {
    args: makeInput({
      htlcs: [makeHtlc({
        amt_msat: '1250',
        resolve_time: '0',
        state: 'PENDING_SETTLE',
      })],
      preimage_released: true,
      settle_date: '0',
      settle_index: '0',
      state: 'PENDING_SETTLE',
    }),
    description: 'An invoice that revealed its secret is confirming',
    expected: makeExpected({
      confirmed_index: undefined,
      confirming: 1,
      confirming_mtokens: '1250',
      is_confirming: true,
      is_secret_revealed: true,
      payments: [makePayment({
        is_confirming: true,
        is_secret_revealed: true,
        mtokens: '1250',
        pending_index: 1,
        tokens: 1,
      })],
    }),
  },
  {
    args: makeInput({
      htlcs: [makeHtlc({
        amt_msat: '1250',
        resolve_time: '0',
        state: 'ACCEPTED',
      })],
      preimage_released: true,
      settle_date: '0',
      settle_index: '0',
      state: 'ACCEPTED',
    }),
    description: 'An accepted invoice that revealed its secret is confirming',
    expected: makeExpected({
      confirmed_index: undefined,
      confirming: 1,
      confirming_mtokens: '1250',
      is_confirming: true,
      is_secret_revealed: true,
      payments: [makePayment({
        is_confirming: true,
        is_secret_revealed: true,
        mtokens: '1250',
        pending_index: 1,
        tokens: 1,
      })],
    }),
  },
  {
    args: makeInput({
      htlcs: [makeHtlc({resolve_time: '2', state: 'SETTLED'})],
      preimage_released: true,
      settle_date: '2',
      state: 'SETTLED',
    }),
    description: 'A confirming invoice that collects its payment is confirmed',
    expected: makeExpected({
      confirmed_at: '1970-01-01T00:00:02.000Z',
      is_confirmed: true,
      is_secret_revealed: true,
      payments: [makePayment({
        confirmed_at: '1970-01-01T00:00:02.000Z',
        is_confirmed: true,
        is_secret_revealed: true,
      })],
      received_mtokens: '1',
    }),
  },
  {
    args: makeInput({
      htlcs: [
        makeHtlc({resolve_time: '2', state: 'FAILED'}),
        makeHtlc({htlc_index: '2', resolve_time: '2', state: 'SETTLED'}),
      ],
      preimage_released: true,
      settle_date: '0',
      settle_index: '0',
      state: 'CANCELED',
    }),
    description: 'A canceled invoice retains its settled amount',
    expected: makeExpected({
      confirmed_index: undefined,
      is_canceled: true,
      is_secret_revealed: true,
      payments: [
        makePayment({
          canceled_at: '1970-01-01T00:00:02.000Z',
          is_canceled: true,
          is_secret_revealed: true,
        }),
        makePayment({
          confirmed_at: '1970-01-01T00:00:02.000Z',
          is_confirmed: true,
          is_secret_revealed: true,
        }),
      ],
      received_mtokens: '1',
    }),
  },
  {
    args: makeInput({
      htlcs: [makeHtlc({resolve_time: '2', state: 'CANCELED'})],
      preimage_released: true,
      settle_date: '0',
      settle_index: '0',
      state: 'CANCELED',
    }),
    description: 'A canceled payment after a reveal has its secret revealed',
    expected: makeExpected({
      confirmed_index: undefined,
      is_canceled: true,
      is_secret_revealed: true,
      payments: [makePayment({
        canceled_at: '1970-01-01T00:00:02.000Z',
        is_canceled: true,
        is_secret_revealed: true,
      })],
    }),
  },
  {
    args: makeInput({
      htlcs: [
        makeHtlc({resolve_time: '1', state: 'CANCELED'}),
        makeHtlc({htlc_index: '2', resolve_time: '2', state: 'SETTLED'}),
      ],
      preimage_released: true,
      settle_date: '2',
      state: 'SETTLED',
    }),
    description: 'An earlier canceled payment shares the revealed secret',
    expected: makeExpected({
      confirmed_at: '1970-01-01T00:00:02.000Z',
      is_confirmed: true,
      is_secret_revealed: true,
      payments: [
        makePayment({
          canceled_at: '1970-01-01T00:00:01.000Z',
          is_canceled: true,
          is_secret_revealed: true,
        }),
        makePayment({
          confirmed_at: '1970-01-01T00:00:02.000Z',
          is_confirmed: true,
          is_secret_revealed: true,
        }),
      ],
      received_mtokens: '1',
    }),
  },
  {
    args: makeInput({
      htlcs: [makeHtlc({resolve_time: '2', state: 'CANCELED'})],
      preimage_released: false,
      settle_date: '0',
      settle_index: '0',
      state: 'CANCELED',
    }),
    description: 'An invoice canceled before a reveal keeps its secret',
    expected: makeExpected({
      confirmed_index: undefined,
      is_canceled: true,
      payments: [makePayment({
        canceled_at: '1970-01-01T00:00:02.000Z',
        is_canceled: true,
      })],
    }),
  },
  {
    args: makeInput({
      amt_paid_msat: '3101',
      amt_paid_sat: '3',
      htlcs: [
        makeHtlc({amt_msat: '600', resolve_time: '2', state: 'SETTLED'}),
        makeHtlc({
          amt_msat: '501',
          htlc_index: '2',
          resolve_time: '2',
          state: 'SETTLED',
        }),
        makeHtlc({
          amt_msat: '2000',
          htlc_index: '3',
          resolve_time: '0',
          state: 'PENDING_SETTLE',
        }),
      ],
      preimage_released: true,
      settle_date: '2',
      state: 'SETTLED',
    }),
    description: 'A confirmed invoice can have a later payment confirming',
    expected: makeExpected({
      confirmed_at: '1970-01-01T00:00:02.000Z',
      confirming: 2,
      confirming_mtokens: '2000',
      is_confirmed: true,
      is_secret_revealed: true,
      payments: [
        makePayment({
          confirmed_at: '1970-01-01T00:00:02.000Z',
          is_confirmed: true,
          is_secret_revealed: true,
          mtokens: '600',
        }),
        makePayment({
          confirmed_at: '1970-01-01T00:00:02.000Z',
          is_confirmed: true,
          is_secret_revealed: true,
          mtokens: '501',
        }),
        makePayment({
          is_confirming: true,
          is_secret_revealed: true,
          mtokens: '2000',
          pending_index: 3,
          tokens: 2,
        }),
      ],
      received: 1,
      received_mtokens: '1101',
    }),
  },
  {
    args: makeInput({
      amt_paid_msat: '3101',
      amt_paid_sat: '3',
      htlcs: [
        makeHtlc({amt_msat: '600', resolve_time: '2', state: 'SETTLED'}),
        makeHtlc({
          amt_msat: '501',
          htlc_index: '2',
          resolve_time: '2',
          state: 'SETTLED',
        }),
        makeHtlc({
          amt_msat: '2000',
          htlc_index: '3',
          resolve_time: '0',
          state: 'ACCEPTED',
        }),
      ],
      preimage_released: true,
      settle_date: '2',
      state: 'SETTLED',
    }),
    description: 'A later accepted payment after a reveal is confirming',
    expected: makeExpected({
      confirmed_at: '1970-01-01T00:00:02.000Z',
      confirming: 2,
      confirming_mtokens: '2000',
      is_confirmed: true,
      is_secret_revealed: true,
      payments: [
        makePayment({
          confirmed_at: '1970-01-01T00:00:02.000Z',
          is_confirmed: true,
          is_secret_revealed: true,
          mtokens: '600',
        }),
        makePayment({
          confirmed_at: '1970-01-01T00:00:02.000Z',
          is_confirmed: true,
          is_secret_revealed: true,
          mtokens: '501',
        }),
        makePayment({
          is_confirming: true,
          is_secret_revealed: true,
          mtokens: '2000',
          pending_index: 3,
          tokens: 2,
        }),
      ],
      received: 1,
      received_mtokens: '1101',
    }),
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, (t, end) => {
    if (!!error) {
      throws(() => rpcInvoiceAsInvoice(args), new Error(error), 'Got err');
    } else {
      deepStrictEqual(rpcInvoiceAsInvoice(args), expected, 'Map to invoice');
    }

    return end();
  });
});
