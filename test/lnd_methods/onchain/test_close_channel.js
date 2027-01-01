const {deepStrictEqual} = require('node:assert').strict;
const EventEmitter = require('node:events');
const {rejects} = require('node:assert').strict;
const test = require('node:test');
const {transactionFromComponents} = require('@alexbosworth/blockchain');

const {closeChannel} = require('./../../../lnd_methods');

const fundingTxId = Buffer.alloc(32).toString('hex');

// A close tx spending a 100,000 capacity channel, paying a 1,000 fee
const {transaction: closeTx} = transactionFromComponents({
  inputs: [{
    id: fundingTxId,
    script: '',
    sequence: 4294967295,
    vout: 0,
    witness: ['00'.repeat(64)],
  }],
  locktime: 0,
  outputs: [
    {script: `0014${'11'.repeat(20)}`, tokens: 49000},
    {script: `0014${'22'.repeat(20)}`, tokens: 50000},
  ],
  version: 2,
});

const emptyPending = {
  pending_force_closing_channels: [],
  pending_open_channels: [],
  waiting_close_channels: [],
};

const waitingClose = ({capacity, hex, point, txid}) => ({
  pending_force_closing_channels: [],
  pending_open_channels: [],
  waiting_close_channels: [{
    channel: {
      capacity: capacity || '100000',
      channel_point: point || `${fundingTxId}:0`,
    },
    closing_tx_hex: hex,
    closing_txid: txid,
    limbo_balance: '1',
  }],
});

const pendingUpdate = ({local, rate, txid, vout}) => ({
  close_pending: {
    fee_per_vbyte: rate,
    local_close_tx: local,
    output_index: vout || 0,
    txid: Buffer.from(txid, 'hex'),
  },
  update: 'close_pending',
});

const closeUpdate = ({success, txid}) => ({
  chan_close: {closing_txid: Buffer.from(txid, 'hex'), success},
  update: 'chan_close',
});

const closed = overrides => ({
  mtokens_per_vbyte: undefined,
  transaction_id: '04030201',
  transaction_vout: 0,
  ...overrides,
});

const makeLnd = ({err, data, pending}) => {
  const pendingResponses = [].concat(pending || []);

  const lnd = {
    default: {
      closeChannel: ({}) => {
        const emitter = new EventEmitter();

        emitter.cancel = () => {};

        process.nextTick(() => {

          if (!!err) {
            return emitter.emit('error', err);
          }

          emitter.emit('data', {update: 'confirmation'});
          emitter.emit('data', {update: 'unknown'});
          emitter.emit('status', {});

          if (!!data) {
            data.forEach(update => emitter.emit('data', update));
          } else {
            emitter.emit('data', {
              close_pending: {
                output_index: 0,
                txid: Buffer.from('01020304', 'hex'),
              },
              update: 'close_pending',
            });
            emitter.emit('data', {
              close_pending: {
                output_index: 0,
                txid: Buffer.from('01020304', 'hex'),
              },
              update: 'close_pending',
            });
          }

          emitter.emit('end', {});
        });

        return emitter;
      },
      connectPeer: ({}, cbk) => cbk(null, {}),
      getChanInfo: ({}, cbk) => {
        return cbk(null, {
          capacity: '1',
          chan_point: `${fundingTxId}:0`,
          channel_id: '000000000',
          node1_policy: {
            disabled: true,
            fee_base_msat: '1',
            fee_rate_milli_msat: '1',
            last_update: 1,
            max_htlc_msat: '1',
            min_htlc: '1',
            time_lock_delta: 1,
          },
          node1_pub: Buffer.alloc(33).toString('hex'),
          node2_policy: {
            disabled: false,
            fee_base_msat: '2',
            fee_rate_milli_msat: '2',
            last_update: 1,
            max_htlc_msat: '2',
            min_htlc: '2',
            time_lock_delta: 2,
          },
          node2_pub: Buffer.alloc(33, 1).toString('hex'),
        });
      },
      listPeers: ({}, cbk) => cbk(null, {
        peers: [{
          address: 'address',
          bytes_recv: '0',
          bytes_sent: '0',
          features: {},
          flap_count: 0,
          last_flap_ns: '0',
          inbound: false,
          ping_time: '0',
          pub_key: Buffer.alloc(33).toString('hex'),
          sat_recv: '0',
          sat_sent: '0',
          sync_type: 'ACTIVE_SYNC',
        }],
      }),
      pendingChannels: ({}, cbk) => {
        const response = pendingResponses.shift() || emptyPending;

        if (!!response.err) {
          return cbk(response.err);
        }

        return cbk(null, response);
      },
    },
  };

  return lnd;
};

const makeArgs = overrides => {
  const args = {
    lnd: makeLnd({}),
    transaction_id: fundingTxId,
    transaction_vout: 0,
  };

  Object.keys(overrides).forEach(k => args[k] = overrides[k]);

  return args;
};

const tests = [
  {
    args: makeArgs({address: 'address', is_force_close: true}),
    description: 'Address cannot be specified on force close',
    error: [400, 'ExpectedCoopCloseWhenCloseAddressSpecified'],
  },
  {
    args: makeArgs({transaction_id: undefined, transaction_vout: undefined}),
    description: 'Either id or transaction outpoint must be specified',
    error: [400, 'ExpectedIdOfChannelToClose'],
  },
  {
    args: makeArgs({lnd: undefined}),
    description: 'LND is required',
    error: [400, 'ExpectedLndToExecuteChannelClose'],
  },
  {
    args: makeArgs({public_key: 'public_key'}),
    description: 'A socket is required when public key is specified',
    error: [400, 'ExpectedBothPublicKeyAndSocketForChannelClose'],
  },
  {
    args: makeArgs({socket: 'socket'}),
    description: 'A public key is required when public key is specified',
    error: [400, 'ExpectedBothPublicKeyAndSocketForChannelClose'],
  },
  {
    args: makeArgs({target_confirmations: 1, tokens_per_vbyte: 1}),
    description: 'Either confs or fee rate is allowed, not both',
    error: [400, 'UnexpectedTokensPerVbyteForChannelClose'],
  },
  {
    args: makeArgs({is_force_close: true, tokens_per_vbyte: 1}),
    description: 'Setting fee rate is not allowed on force closes',
    error: [400, 'UnexpectedFeeSettingForForceCloseChannel'],
  },
  {
    args: makeArgs({max_tokens_per_vbyte: 0.5}),
    description: 'A maximum fee rate below one is not supported',
    error: [400, 'ExpectedValidMaxTokensPerVbyteForChannelClose'],
  },
  {
    args: makeArgs({max_tokens_per_vbyte: '12.345678901'}),
    description: 'A valid maximum fee rate is required',
    error: [400, 'ExpectedValidMaxTokensPerVbyteForChannelClose'],
  },
  {
    args: makeArgs({tokens_per_vbyte: 0.5}),
    description: 'A fee rate below one is not supported',
    error: [400, 'ExpectedValidTokensPerVbyteForChannelClose'],
  },
  {
    args: makeArgs({tokens_per_vbyte: '12.345678901'}),
    description: 'A valid fee rate is required',
    error: [400, 'ExpectedValidTokensPerVbyteForChannelClose'],
  },
  {
    args: makeArgs({lnd: makeLnd({pending: [{err: 'err'}]})}),
    description: 'A pending channels error is returned',
    error: [503, 'UnexpectedPendingChannelsErr', {err: 'err'}],
  },
  {
    args: makeArgs({lnd: makeLnd({data: [{update: 'close_pending'}]})}),
    description: 'Close pending data is expected',
    error: [503, 'ExpectedClosePendingData'],
  },
  {
    args: makeArgs({lnd: makeLnd({err: 'err'})}),
    description: 'Opening error event is returned',
    error: [503, 'UnexpectedCloseChannelError', {err: 'err'}],
  },
  {
    args: makeArgs({
      lnd: makeLnd({data: [{close_pending: {}, update: 'close_pending'}]}),
    }),
    description: 'Close tx vout is expected',
    error: [503, 'ExpectedOutputIndexForPendingChanClose'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        data: [{close_pending: {output_index: 0}, update: 'close_pending'}],
      }),
    }),
    description: 'Close tx id is expected',
    error: [503, 'ExpectedClosePendingTransactionId'],
  },
  {
    args: makeArgs({
      public_key: Buffer.alloc(33).toString('hex'),
      socket: 'socket',
    }),
    description: 'A peer is connected before closing',
    expected: closed({}),
  },
  {
    args: makeArgs({id: 'id'}),
    description: 'An id can be specified instead of the outpoint',
    expected: closed({}),
  },
  {
    args: makeArgs({}),
    description: 'A channel is closed',
    expected: closed({}),
  },
  {
    args: makeArgs({tokens_per_vbyte: 1}),
    description: 'A channel is closed with a tx fee',
    expected: closed({}),
  },
  {
    args: makeArgs({is_graceful_close: true}),
    description: 'A channel is closed with a graceful exit',
    expected: closed({}),
  },
  {
    args: makeArgs({is_force_close: true}),
    description: 'A channel is force closed',
    expected: closed({}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        data: [pendingUpdate({local: false, rate: '0', txid: '01020304'})],
      }),
    }),
    description: 'A legacy cooperative close tx is returned',
    expected: closed({}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        data: [pendingUpdate({local: false, rate: '9', txid: '05060708'})],
      }),
    }),
    description: 'A first close returns a peer RBF close tx',
    expected: closed({transaction_id: '08070605'}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        data: [pendingUpdate({local: false, rate: '9', txid: '05060708'})],
        pending: [waitingClose({point: `${fundingTxId}:1`})],
      }),
    }),
    description: 'A pending close of another channel is not a fee bump',
    expected: closed({transaction_id: '08070605'}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        data: [
          pendingUpdate({local: false, rate: '9', txid: '05060708'}),
          pendingUpdate({local: true, rate: '10', txid: '01020304'}),
        ],
        pending: [waitingClose({})],
      }),
      tokens_per_vbyte: 10,
    }),
    description: 'A fee bump skips a peer RBF close tx for its own close tx',
    expected: closed({}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        data: [pendingUpdate({local: false, rate: '9', txid: '05060708'})],
        pending: [waitingClose({})],
      }),
    }),
    description: 'The stream ending without a close tx result is an error',
    error: [503, 'ExpectedClosePendingBeforeCloseChannelEnd'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        data: [
          pendingUpdate({local: true, rate: '5', txid: '05060708'}),
          pendingUpdate({local: true, rate: '10', txid: '01020304'}),
        ],
      }),
      tokens_per_vbyte: 10,
    }),
    description: 'An earlier local offer below the requested rate is skipped',
    expected: closed({}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        data: [pendingUpdate({local: true, rate: '5', txid: '01020304'})],
      }),
      tokens_per_vbyte: 5.5,
    }),
    description: 'A fractional fee rate is compared as the whole rate sent',
    expected: closed({}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        data: [pendingUpdate({local: false, rate: '5', txid: '05060708'})],
      }),
      tokens_per_vbyte: 10,
    }),
    description: 'A first close returns a peer close tx below the rate',
    expected: closed({transaction_id: '08070605'}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        data: [
          pendingUpdate({local: false, rate: '9', txid: '05060708'}),
          pendingUpdate({local: true, rate: '10', txid: '01020304'}),
        ],
        pending: [waitingClose({point: `${'ab'.repeat(32)}:0`})],
      }),
      tokens_per_vbyte: 10,
      transaction_id: 'AB'.repeat(32),
    }),
    description: 'An uppercase funding tx id is matched for a fee bump',
    expected: closed({}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        data: [
          pendingUpdate({local: false, rate: '9', txid: '05060708', vout: 1}),
          closeUpdate({success: true, txid: '05060708'}),
        ],
        pending: [waitingClose({})],
      }),
    }),
    description: 'A confirmed close tx keeps the vout of its pending update',
    expected: closed({transaction_id: '08070605', transaction_vout: 1}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({data: [closeUpdate({success: true, txid: '05060708'})]}),
    }),
    description: 'An unseen confirmed close tx is returned',
    expected: closed({transaction_id: '08070605'}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        data: [
          pendingUpdate({local: true, rate: '5', txid: '05060708'}),
          closeUpdate({success: true, txid: '05060708'}),
        ],
      }),
      tokens_per_vbyte: 10,
    }),
    description: 'A confirmed earlier local offer is returned',
    expected: closed({transaction_id: '08070605'}),
  },
  {
    args: makeArgs({lnd: makeLnd({data: [{update: 'chan_close'}]})}),
    description: 'A close update is expected to have a closing tx id',
    error: [503, 'ExpectedClosingTransactionIdForClose'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        data: [
          {chan_close: {closing_txid: Buffer.alloc(0)}, update: 'chan_close'},
        ],
      }),
    }),
    description: 'A close update is expected to have a non-empty tx id',
    error: [503, 'ExpectedClosingTransactionIdForClose'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({data: [closeUpdate({success: false, txid: '05060708'})]}),
    }),
    description: 'An unsuccessful close update is an error',
    error: [503, 'UnexpectedUnsuccessfulChannelClose'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        pending: [
          emptyPending,
          waitingClose({hex: closeTx, txid: '04030201'}),
        ],
      }),
    }),
    description: 'The fee rate of the close tx is returned',
    expected: closed({mtokens_per_vbyte: 7692}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        pending: [
          emptyPending,
          waitingClose({hex: closeTx, txid: '0a0b0c0d'}),
        ],
      }),
    }),
    description: 'No fee rate is returned when the pending tx is another tx',
    expected: closed({}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        pending: [emptyPending, waitingClose({txid: '04030201'})],
      }),
    }),
    description: 'No fee rate is returned when there is no raw close tx',
    expected: closed({}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({pending: [emptyPending, {err: 'err'}]}),
    }),
    description: 'No fee rate is returned when the close tx lookup fails',
    expected: closed({}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        pending: [emptyPending, waitingClose({hex: '00', txid: '04030201'})],
      }),
    }),
    description: 'No fee rate is returned when the close tx is invalid',
    expected: closed({}),
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        pending: [
          emptyPending,
          waitingClose({capacity: '1000', hex: closeTx, txid: '04030201'}),
        ],
      }),
    }),
    description: 'No fee rate is returned when outputs exceed the capacity',
    expected: closed({}),
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(closeChannel(args), error, 'Got expected error');
    } else {
      const res = await closeChannel(args);

      deepStrictEqual(res, expected, 'Got expected result');
    }

    return;
  });
});
