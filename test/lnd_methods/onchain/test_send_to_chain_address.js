const {deepEqual} = require('node:assert').strict;
const {rejects} = require('node:assert').strict;
const test = require('node:test');

const {sendToChainAddress} = require('./../../../lnd_methods');

const txId = Buffer.alloc(32).toString('hex');

const makeArgs = overrides => {
  const args = {
    address: 'address',
    lnd: {
      default: {
        sendCoins: ({}, cbk) => cbk(null, {
          txid: Buffer.alloc(32).toString('hex'),
        }),
      },
    },
    tokens: 1,
  };

  Object.keys(overrides).forEach(k => args[k] = overrides[k]);

  return args;
};

const makeExpected = overrides => {
  const args = {
    confirmation_count: 0,
    id: Buffer.alloc(32).toString('hex'),
    is_confirmed: false,
    is_outgoing: true,
    tokens: 1,
  };

  Object.keys(overrides).forEach(k => args[k] = overrides[k]);

  return args;
};

const tests = [
  {
    args: makeArgs({address: undefined}),
    description: 'Expected address to send to chain address',
    error: [400, 'ExpectedChainAddressToSendTo'],
  },
  {
    args: makeArgs({fee_tokens_per_vbyte: 0.5}),
    description: 'A fee rate below one is not supported',
    error: [400, 'ExpectedValidFeeRateToSendFundsOnChain'],
  },
  {
    args: makeArgs({fee_tokens_per_vbyte: '12.345678901'}),
    description: 'A string of a fee rate is expected to be a whole number',
    error: [400, 'ExpectedValidFeeRateToSendFundsOnChain'],
  },
  {
    args: makeArgs({inputs: 'inputs'}),
    description: 'Inputs to spend are expected in an array',
    error: [400, 'ExpectedArrayOfInputsToSendFundsOnChain'],
  },
  {
    args: makeArgs({inputs: false}),
    description: 'False inputs do not mean that there are no inputs',
    error: [400, 'ExpectedArrayOfInputsToSendFundsOnChain'],
  },
  {
    args: makeArgs({inputs: ''}),
    description: 'Empty inputs do not mean that there are no inputs',
    error: [400, 'ExpectedArrayOfInputsToSendFundsOnChain'],
  },
  {
    args: makeArgs({inputs: []}),
    description: 'Inputs to spend are expected when they are specified',
    error: [400, 'ExpectedInputsToSpendToSendFundsOnChain'],
  },
  {
    args: makeArgs({inputs: [{transaction_id: txId}]}),
    description: 'Inputs to spend are expected to have an output index',
    error: [400, 'ExpectedOutpointsOfInputsToSendFundsOnChain'],
  },
  {
    args: makeArgs({
      inputs: [{transaction_id: txId, transaction_vout: 4294967296}],
    }),
    description: 'An output index is expected to fit in the LND request',
    error: [400, 'ExpectedOutpointsOfInputsToSendFundsOnChain'],
  },
  {
    args: makeArgs({
      inputs: [{transaction_id: txId, transaction_vout: -1}],
    }),
    description: 'An output index is expected to not be negative',
    error: [400, 'ExpectedOutpointsOfInputsToSendFundsOnChain'],
  },
  {
    args: makeArgs({
      inputs: [{transaction_id: txId, transaction_vout: 4294967295}],
      lnd: {default: {sendCoins: (req, cbk) => cbk(req.outpoints)}},
    }),
    description: 'Inputs to spend are passed to LND',
    error: [
      500,
      'UnexpectedSendCoinsError',
      {err: [{output_index: 4294967295, txid_str: txId}]},
    ],
  },
  {
    args: makeArgs({lnd: undefined}),
    description: 'Expected lnd to send to chain address',
    error: [400, 'ExpectedLndForChainSendRequest'],
  },
  {
    args: makeArgs({tokens: undefined}),
    description: 'Expected tokens to send to chain address',
    error: [400, 'MissingTokensToSendOnChain'],
  },
  {
    args: makeArgs({tokens: 0.1}),
    description: 'Expected non-fractional tokens to send to chain address',
    error: [400, 'ExpectedWholeNumberAmountToSendFundsOnChain'],
  },
  {
    args: makeArgs({is_send_all: true, tokens: 1}),
    description: 'Expected either send all or tokens to send to chain address',
    error: [400, 'ExpectedNoTokensSpecifiedWhenSendingAllFunds'],
  },
  {
    args: makeArgs({wss: 'wss'}),
    description: 'A wss array is expected to send to chain address',
    error: [400, 'ExpectedWssArrayForChainSend'],
  },
  {
    args: makeArgs({wss: ['wss']}),
    description: 'A log method is expected to send to chain address',
    error: [400, 'ExpectedLogFunctionForChainSendSocketAnnounce'],
  },
  {
    args: makeArgs({
      lnd: {
        default: {
          sendCoins: ({}, cbk) => cbk({
            details: 'insufficient funds available to construct transaction',
          }),
        },
      }
    }),
    description: 'Low funds error is returned',
    error: [503, 'InsufficientBalanceToSendToChainAddress'],
  },
  {
    args: makeArgs({lnd: {default: {sendCoins: ({}, cbk) => cbk('err')}}}),
    description: 'An LND error is passed back',
    error: [500, 'UnexpectedSendCoinsError', {err: 'err'}],
  },
  {
    args: makeArgs({lnd: {default: {sendCoins: ({}, cbk) => cbk()}}}),
    description: 'A response is expected',
    error: [500, 'ExpectedResponseFromSendCoinsRequest'],
  },
  {
    args: makeArgs({lnd: {default: {sendCoins: ({}, cbk) => cbk(null, {})}}}),
    description: 'A tx id is expected',
    error: [500, 'ExpectedTransactionIdForSendCoinsTransaction'],
  },
  {
    args: makeArgs({log: console.log, wss: [{clients: [null]}]}),
    description: 'Send coins with null wss client',
    expected: makeExpected({}),
  },
  {
    args: makeArgs({log: console.log, wss: [{clients: [{}]}]}),
    description: 'Send coins with no ready state',
    expected: makeExpected({}),
  },
  {
    args: makeArgs({log: () => {}, wss: [{clients: [{readyState: 1}]}]}),
    description: 'Send coins with no send method',
    expected: makeExpected({}),
  },
  {
    args: makeArgs({
      is_send_all: true,
      log: () => {},
      wss: [{clients: [{readyState: 1, send: () => {}}]}],
      tokens: undefined,
    }),
    description: 'Send coins with broadcast',
    expected: makeExpected({tokens: undefined}),
  },
  {
    args: makeArgs({}),
    description: 'Send coins',
    expected: makeExpected({}),
  },
  {
    args: makeArgs({fee_tokens_per_vbyte: 1}),
    description: 'Send coins with a fee rate',
    expected: makeExpected({}),
  },
  {
    args: makeArgs({utxo_selection: 'random'}),
    description: 'Send coins with coin selection',
    expected: makeExpected({}),
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(() => sendToChainAddress(args), error, 'Got err');
    } else {
      const res = await sendToChainAddress(args);

      deepEqual(res, expected, 'Got expected result');
    }

    return;
  });
});
