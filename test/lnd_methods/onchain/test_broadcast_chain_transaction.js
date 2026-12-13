const {deepStrictEqual} = require('node:assert').strict;
const {rejects} = require('node:assert').strict;
const test = require('node:test');
const {idForTransaction} = require('@alexbosworth/blockchain');
const {transactionFromComponents} = require('@alexbosworth/blockchain');

const {broadcastChainTransaction} = require('./../../../lnd_methods');
const {transaction} = require('./../fixtures/transaction');

const asHex = buffer => buffer.toString('hex');
const neutrinoErr = 'max fee rate is not supported for neutrino package ' +
  'broadcast';
const unknownMethod = 'unknown method SubmitPackage for service ' +
  'walletrpc.WalletKit';

// A parent transaction that is distinct from the transaction it funds
const {transaction: parent} = transactionFromComponents({
  inputs: [{
    id: Buffer.alloc(32, 1).toString('hex'),
    script: '',
    sequence: 0,
    vout: 0,
  }],
  locktime: 0,
  outputs: [{script: `0014${'11'.repeat(20)}`, tokens: 1e5}],
  version: 2,
});

const spending = ({ids, tokens, vout}) => transactionFromComponents({
  inputs: ids.map(id => ({id, script: '', sequence: 0, vout: vout || 0})),
  locktime: 0,
  outputs: [{script: `0014${'22'.repeat(20)}`, tokens}],
  version: 2,
}).transaction;

const idOf = transaction => idForTransaction({transaction}).id;

// A transaction that spends the parent
const child = spending({ids: [idOf(parent)], tokens: 1e4});
const childId = idOf(child);

// A second parent that spends the first parent, and a child of both
const parent2 = spending({ids: [idOf(parent)], tokens: 2e4});
const child2 = spending({ids: [idOf(parent), idOf(parent2)], tokens: 1e4});

// A package result of an accepted parent and a rejected child
const partialResult = {
  package_msg: 'transaction failed',
  replaced_transactions: [],
  tx_results: {
    parent: {error: '', other_wtxid: '', txid: 'parent'},
    child: {error: 'insufficient fee', other_wtxid: '', txid: 'child'},
  },
};

const makeLnd = overrides => {
  const wallet = {
    publishTransaction: ({}, cbk) => cbk(null, {}),
    submitPackage: ({}, cbk) => cbk(null, {
      package_msg: 'success',
      replaced_transactions: ['replaced'],
      tx_results: {},
    }),
  };

  Object.keys(overrides).forEach(k => wallet[k] = overrides[k]);

  return {wallet};
};

const makeArgs = overrides => {
  const args = {
    lnd: makeLnd({}),
    parent_transactions: [parent],
    transaction: child,
  };

  Object.keys(overrides).forEach(k => args[k] = overrides[k]);

  return args;
};

const tests = [
  {
    args: {},
    description: 'LND is required',
    error: [400, 'ExpectedWalletRpcLndToSendRawTransaction'],
  },
  {
    args: makeArgs({parent_transactions: transaction}),
    description: 'Parent transactions are expected in an array',
    error: [400, 'ExpectedArrayOfParentTransactionsToBroadcast'],
  },
  {
    args: makeArgs({parent_transactions: []}),
    description: 'Parent transactions are expected when a list is given',
    error: [400, 'ExpectedParentTransactionsToBroadcast'],
  },
  {
    args: makeArgs({description: 'description', parent_transactions: []}),
    description: 'A label with an empty parent list is not expected',
    error: [400, 'ExpectedParentTransactionsToBroadcast'],
  },
  {
    args: makeArgs({parent_transactions: Array(25).fill(transaction)}),
    description: 'A package can have at most 24 parent transactions',
    error: [400, 'ExpectedAtMost24ParentTransactionsToBroadcast'],
  },
  {
    args: makeArgs({description: 'description'}),
    description: 'A label is not expected with parent transactions',
    error: [400, 'UnexpectedDescriptionForPackageBroadcast'],
  },
  {
    args: makeArgs({lnd: makeLnd({submitPackage: undefined})}),
    description: 'LND is required to broadcast a package',
    error: [400, 'ExpectedWalletRpcLndToBroadcastPackage'],
  },
  {
    args: makeArgs({max_tokens_per_vbyte: 1.5}),
    description: 'A fee rate ceiling is expected to be a whole number',
    error: [400, 'ExpectedWholePositiveMaxTokensPerVbyte'],
  },
  {
    args: makeArgs({is_without_fee_rate_limit: true, max_tokens_per_vbyte: 1}),
    description: 'A fee rate ceiling is not expected with no fee rate limit',
    error: [400, 'UnexpectedMaxTokensPerVbyteWithoutFeeRateLimit'],
  },
  {
    args: makeArgs({max_tokens_per_vbyte: 1, parent_transactions: undefined}),
    description: 'A fee rate ceiling is expected with parent transactions',
    error: [400, 'ExpectedParentTransactionsForFeeRateLimit'],
  },
  {
    args: makeArgs({
      is_without_fee_rate_limit: true,
      parent_transactions: undefined,
    }),
    description: 'No fee rate limit is expected with parent transactions',
    error: [400, 'ExpectedParentTransactionsForFeeRateLimit'],
  },
  {
    args: makeArgs({parent_transactions: undefined, transaction: undefined}),
    description: 'Raw transaction is required',
    error: [400, 'ExpectedTransactionHexStringToBroadcastToPeers'],
  },
  {
    args: makeArgs({parent_transactions: ['00']}),
    description: 'Parent transactions are expected to be raw transactions',
    error: [400, 'ExpectedParentTransactionHexStringsToBroadcast'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({publishTransaction: ({}, cbk) => cbk('err')}),
      parent_transactions: undefined,
    }),
    description: 'Expected error is returned',
    error: [503, 'UnexpectedErrBroadcastingRawTx', {err: 'err'}],
  },
  {
    args: makeArgs({
      lnd: makeLnd({publishTransaction: ({}, cbk) => cbk()}),
      parent_transactions: undefined,
    }),
    description: 'A result is required',
    error: [503, 'ExpectedResultOfBroadcastRawTransaction'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        publishTransaction: ({}, cbk) => cbk(null, {publish_error: 'err'}),
      }),
      parent_transactions: undefined,
    }),
    description: 'Failure to broadcast error is returned',
    error: [
      503,
      'FailedToBroadcastRawTransaction',
      {res: {publish_error: 'err'}},
    ],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        publishTransaction: ({}, cbk) => cbk({
          details: 'unmatched backend error: -26: mempool min fee not met, 123 < 1234',
        }),
      }),
      parent_transactions: undefined,
    }),
    description: 'Minimum relay fee not met',
    error: [
      503,
      'ChainBackendMinimumRelayFeeNotMet',
      {
        fee: 123,
        minimum: 1234,
      },
    ],
  },
  {
    args: makeArgs({
      description: 'description',
      lnd: makeLnd({publishTransaction: (req, cbk) => cbk(req.label)}),
      parent_transactions: undefined,
    }),
    description: 'A transaction is published with its label',
    error: [503, 'UnexpectedErrBroadcastingRawTx', {err: 'description'}],
  },
  {
    args: makeArgs({parent_transactions: undefined}),
    description: 'A transaction is published',
    expected: {id: childId},
  },
  {
    args: makeArgs({parent_transactions: [parent, parent]}),
    description: 'A parent transaction is not expected twice',
    error: [400, 'UnexpectedDuplicateParentTransaction'],
  },
  {
    args: makeArgs({parent_transactions: [parent, transaction]}),
    description: 'Parent transactions are expected to be spent by the child',
    error: [400, 'ExpectedParentTransactionsSpentByTransaction'],
  },
  {
    args: makeArgs({
      transaction: spending({ids: [idOf(parent)], tokens: 1e4, vout: 1}),
    }),
    description: 'A child is expected to spend outputs that its parents have',
    error: [400, 'ExpectedTransactionToSpendExistingParentOutputs'],
  },
  {
    args: makeArgs({
      parent_transactions: [parent, parent2],
      transaction: child2,
    }),
    description: 'A parent transaction is not expected to spend a parent',
    error: [400, 'UnexpectedParentTransactionSpendingParent'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        submitPackage: ({}, cbk) => cbk({details: unknownMethod}),
      }),
    }),
    description: 'LND without package broadcast support returns an error',
    error: [501, 'BackingLndDoesNotSupportPackageBroadcast'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        submitPackage: ({}, cbk) => cbk({details: 'unimplemented'}),
      }),
    }),
    description: 'A chain backend without package support returns an error',
    error: [501, 'ChainBackendDoesNotSupportPackageBroadcast'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        submitPackage: ({}, cbk) => cbk({details: neutrinoErr}),
      }),
      max_tokens_per_vbyte: 1,
    }),
    description: 'A neutrino backend does not support a fee rate ceiling',
    error: [501, 'ChainBackendDoesNotSupportPackageFeeRateLimit'],
  },
  {
    args: makeArgs({lnd: makeLnd({submitPackage: ({}, cbk) => cbk('err')})}),
    description: 'An unexpected package broadcast error is returned',
    error: [503, 'UnexpectedErrBroadcastingPackage', {err: 'err'}],
  },
  {
    args: makeArgs({lnd: makeLnd({submitPackage: ({}, cbk) => cbk()})}),
    description: 'A package broadcast result is expected',
    error: [503, 'ExpectedResultOfBroadcastPackage'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        submitPackage: ({}, cbk) => cbk(null, {replaced_transactions: []}),
      }),
    }),
    description: 'Package transaction results are expected',
    error: [503, 'ExpectedTransactionResultsOfBroadcastPackage'],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        submitPackage: (req, cbk) => cbk({
          raw_txs: req.raw_txs.map(asHex),
          sat_per_vbyte: req.sat_per_vbyte,
        }),
      }),
    }),
    description: 'Parents are sent first and no ceiling uses the default',
    error: [
      503,
      'UnexpectedErrBroadcastingPackage',
      {err: {raw_txs: [parent, child], sat_per_vbyte: undefined}},
    ],
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        submitPackage: (req, cbk) => cbk({sat_per_vbyte: req.sat_per_vbyte}),
      }),
      max_tokens_per_vbyte: 5,
    }),
    description: 'A fee rate ceiling is sent with the package',
    error: [
      503,
      'UnexpectedErrBroadcastingPackage',
      {err: {sat_per_vbyte: 5}},
    ],
  },
  {
    args: makeArgs({
      is_without_fee_rate_limit: true,
      lnd: makeLnd({
        submitPackage: (req, cbk) => cbk({sat_per_vbyte: req.sat_per_vbyte}),
      }),
    }),
    description: 'No fee rate limit is sent as a zero fee rate ceiling',
    error: [
      503,
      'UnexpectedErrBroadcastingPackage',
      {err: {sat_per_vbyte: 0}},
    ],
  },
  {
    args: makeArgs({}),
    description: 'A transaction is published with its parents',
    expected: {id: childId, replaced_transaction_ids: ['replaced']},
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        submitPackage: ({}, cbk) => cbk(null, {
          package_msg: 'broadcast-unverified',
          replaced_transactions: [],
          tx_results: {},
        }),
      }),
    }),
    description: 'A package published without a mempool check is returned',
    expected: {id: childId, replaced_transaction_ids: []},
  },
  {
    args: makeArgs({
      lnd: makeLnd({
        submitPackage: ({}, cbk) => cbk(null, {
          package_msg: 'transaction failed',
          replaced_transactions: [],
          tx_results: {
            child: {error: 'missing inputs', other_wtxid: '', txid: 'child'},
          },
        }),
      }),
    }),
    description: 'A package with nothing accepted returns an error',
    error: [
      503,
      'FailedToBroadcastRawTransaction',
      {
        message: 'transaction failed',
        rejected: [{id: 'child', reason: 'missing inputs'}],
      },
    ],
  },
  {
    args: makeArgs({
      lnd: makeLnd({submitPackage: ({}, cbk) => cbk(null, partialResult)}),
    }),
    description: 'A package with only some accepted returns an error',
    error: [
      503,
      'PackageBroadcastNotFullyAccepted',
      {
        message: 'transaction failed',
        rejected: [{id: 'child', reason: 'insufficient fee'}],
      },
    ],
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(() => broadcastChainTransaction(args), error, 'Got error');

      return;
    }

    const res = await broadcastChainTransaction(args);

    deepStrictEqual(res, expected, 'Got expected result');

    return;
  });
});
