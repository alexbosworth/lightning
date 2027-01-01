const {deepStrictEqual} = require('node:assert').strict;
const {rejects} = require('node:assert').strict;
const test = require('node:test');

const {sendToChainOutputScripts} = require('./../../../lnd_methods');
const {transaction, transactionId} = require('./../fixtures/transaction');

const makeArgs = overrides => {
  const args = {
    lnd: {
      wallet: {
        sendOutputs: ({}, cbk) => cbk(null, {
          raw_tx: Buffer.from(transaction, 'hex'),
        }),
      },
    },
    send_to: [{script: '00', tokens: 1}],
  };

  Object.keys(overrides).forEach(k => args[k] = overrides[k]);

  return args;
};

const tests = [
  {
    args: makeArgs({lnd: undefined}),
    description: 'Expected lnd to send to chain scripts',
    error: [400, 'ExpectedLndToSendToChainOutputScripts'],
  },
  {
    args: makeArgs({send_to: undefined}),
    description: 'Expected outputs to send to chain scripts',
    error: [400, 'ExpectedSendToOutputScriptsAndTokens'],
  },
  {
    args: makeArgs({send_to: [{script: '00', tokens: 1000000.5}]}),
    description: 'Amounts to send are expected to be whole numbers',
    error: [400, 'ExpectedWholeNumberAmountsToSendToScripts'],
  },
  {
    args: makeArgs({
      lnd: {
        wallet: {
          sendOutputs: ({outputs}, cbk) => cbk(outputs.map(n => n.value)),
        },
      },
      send_to: [{script: '00', tokens: 1000000}, {script: '01', tokens: '2'}],
    }),
    description: 'Amounts to send are sent unchanged',
    error: [
      500,
      'UnexpectedSendToChainOutputScriptsErr',
      {err: ['1000000', '2']},
    ],
  },
  {
    args: makeArgs({fee_mtokens_per_vbyte: 1, fee_tokens_per_vbyte: 1}),
    description: 'Only one of fee mtokens and fee tokens can be set',
    error: [400, 'ExpectedEitherFeeMtokensOrTokensPerVbyteNotBoth'],
  },
  {
    args: makeArgs({fee_mtokens_per_vbyte: 0}),
    description: 'Fee mtokens are expected to be a positive integer',
    error: [400, 'ExpectedPositiveFeeMtokensPerVbyteToSendToChain'],
  },
  {
    args: makeArgs({fee_tokens_per_vbyte: -1}),
    description: 'A fee rate cannot be negative',
    error: [400, 'ExpectedValidFeeTokensPerVbyteToSendToChain'],
  },
  {
    args: makeArgs({fee_tokens_per_vbyte: NaN}),
    description: 'A fee rate is expected to be a number',
    error: [400, 'ExpectedValidFeeTokensPerVbyteToSendToChain'],
  },
  {
    args: makeArgs({
      fee_mtokens_per_vbyte: 5001,
      lnd: {wallet: {sendOutputs: (req, cbk) => cbk(req.sat_per_kw)}},
    }),
    description: 'A fee mtokens rate is sent rounded up to tokens per kw',
    error: [500, 'UnexpectedSendToChainOutputScriptsErr', {err: 1251}],
  },
  {
    args: makeArgs({
      fee_tokens_per_vbyte: 5.001,
      lnd: {wallet: {sendOutputs: (req, cbk) => cbk(req.sat_per_kw)}},
    }),
    description: 'A fractional fee rate is sent rounded up to tokens per kw',
    error: [500, 'UnexpectedSendToChainOutputScriptsErr', {err: 1251}],
  },
  {
    args: makeArgs({
      lnd: {wallet: {sendOutputs: (req, cbk) => cbk(req.sat_per_kw)}},
    }),
    description: 'The minimum fee rate is sent when there is no fee rate',
    error: [500, 'UnexpectedSendToChainOutputScriptsErr', {err: 250}],
  },
  {
    args: makeArgs({lnd: {wallet: {sendOutputs: ({}, cbk) => cbk('err')}}}),
    description: 'An LND error is passed back',
    error: [500, 'UnexpectedSendToChainOutputScriptsErr', {err: 'err'}],
  },
  {
    args: makeArgs({lnd: {wallet: {sendOutputs: ({}, cbk) => cbk()}}}),
    description: 'A response is expected',
    error: [500, 'ExpectedResponseForSendToChainOutputsRequest'],
  },
  {
    args: makeArgs({lnd: {wallet: {sendOutputs: ({}, cbk) => cbk(null, {})}}}),
    description: 'A raw tx is expected',
    error: [500, 'ExpectedRawTransactionInSendToOutputsResponse'],
  },
  {
    args: makeArgs({}),
    description: 'Send coins',
    expected: {
      transaction,
      confirmation_count: 0,
      id: transactionId,
      is_confirmed: false,
      is_outgoing: true,
      tokens: 1,
    },
  },
  {
    args: makeArgs({
      send_to: [{script: '00', tokens: 1000}, {script: '01', tokens: '2000'}],
    }),
    description: 'The total sent is a number',
    expected: {
      transaction,
      confirmation_count: 0,
      id: transactionId,
      is_confirmed: false,
      is_outgoing: true,
      tokens: 3000,
    },
  },
  {
    args: makeArgs({utxo_selection: 'random'}),
    description: 'Send coins with coin selection',
    expected: {
      transaction,
      confirmation_count: 0,
      id: transactionId,
      is_confirmed: false,
      is_outgoing: true,
      tokens: 1,
    },
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(() => sendToChainOutputScripts(args), error, 'Got err');
    } else {
      const res = await sendToChainOutputScripts(args);

      deepStrictEqual(res, expected, 'Got expected result');
    }

    return;
  });
});
