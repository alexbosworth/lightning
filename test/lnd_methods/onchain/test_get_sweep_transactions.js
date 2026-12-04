const {componentsOfTransaction} = require('@alexbosworth/blockchain');
const {deepStrictEqual} = require('node:assert').strict;
const {idForTransaction} = require('@alexbosworth/blockchain');
const {rejects} = require('node:assert').strict;
const test = require('node:test');
const {transactionFromComponents} = require('@alexbosworth/blockchain');

const {getSweepTransactions} = require('./../../../lnd_methods');
const {transaction} = require('./../fixtures/transaction');
const {transactionInputId} = require('./../fixtures/transaction');

const defaultId = Buffer.alloc(32).toString('hex');
const parent = componentsOfTransaction({transaction});
const {id: parentId} = idForTransaction({transaction});
const {transaction: sweep} = transactionFromComponents({
  ...parent,
  inputs: [{...parent.inputs[0], id: parentId}],
});
const {id: sweepId} = idForTransaction({transaction: sweep});

const makeTransaction = overrides => ({
  amount: '1',
  block_hash: defaultId,
  block_height: 1,
  dest_addresses: ['address'],
  num_confirmations: 1,
  previous_outpoints: [],
  raw_tx_hex: transaction,
  time_stamp: '1',
  total_fees: '1',
  tx_hash: defaultId,
  ...overrides,
});

const makeDefault = ({transactions = [makeTransaction({})]}) => ({
  getTransactions: ({}, cbk) => cbk(null, {transactions}),
});

const makeWallet = ({ids = [defaultId]}) => ({
  listSweeps: ({}, cbk) => cbk(null, {
    transaction_ids: {transaction_ids: ids},
  }),
});

const expectedSweep = {
  transaction,
  block_id: defaultId,
  confirmation_count: 1,
  confirmation_height: 1,
  created_at: '1970-01-01T00:00:01.000Z',
  description: undefined,
  fee: 1,
  id: defaultId,
  is_confirmed: true,
  is_outgoing: false,
  output_addresses: ['address'],
  spends: [{transaction_id: transactionInputId, transaction_vout: 0}],
  tokens: 1,
};

const tests = [
  {
    args: {},
    description: 'LND Object is required to get sweep transactions',
    error: [400, 'ExpectedLndToGetSweepTransactions'],
  },
  {
    args: {lnd: {wallet: {listSweeps: ({}, cbk) => cbk('err')}}},
    description: 'Errors are passed back',
    error: [503, 'UnexpectedGetSweepTxError', {err: 'err'}],
  },
  {
    args: {
      lnd: {
        wallet: {
          listSweeps: ({}, cbk) => cbk({
            details: 'unknown service walletrpc.WalletKit',
          }),
        },
      },
    },
    description: 'Sweep method not supported is returned',
    error: [501, 'BackingLndDoesNotSupportListingSweeps'],
  },
  {
    args: {lnd: {wallet: {listSweeps: ({}, cbk) => cbk()}}},
    description: 'A result is expected from the list sweeps method',
    error: [503, 'ExpectedResponseForGetSweepTxRequest'],
  },
  {
    args: {lnd: {wallet: {listSweeps: ({}, cbk) => cbk(null, {})}}},
    description: 'Transaction details are expected in sweeps response',
    error: [503, 'ExpectedTransactionIdsInSweepTxResponse'],
  },
  {
    args: {
      lnd: {
        wallet: {
          listSweeps: ({}, cbk) => cbk(null, {transaction_ids: {}}),
        },
      },
    },
    description: 'Transaction ids are expected in transaction details',
    error: [503, 'ExpectedArrayOfTransactionIdsInSweepsResponse'],
  },
  {
    args: {lnd: {default: makeDefault({}), wallet: makeWallet({})}},
    description: 'Sweep transactions are returned',
    expected: {transactions: [expectedSweep]},
  },
  {
    args: {
      lnd: {
        default: makeDefault({transactions: [
          makeTransaction({tx_hash: parentId}),
          makeTransaction({raw_tx_hex: sweep, tx_hash: sweepId}),
        ]}),
        wallet: makeWallet({ids: [sweepId]}),
      },
    },
    description: 'A sweep includes the output amount of a known parent',
    expected: {
      transactions: [{
        ...expectedSweep,
        id: sweepId,
        spends: [{tokens: 1, transaction_id: parentId, transaction_vout: 0}],
        transaction: sweep,
      }],
    },
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(() => getSweepTransactions(args), error, 'Got error');
    } else {
      const res = await getSweepTransactions(args);

      deepStrictEqual(res.transactions, expected.transactions, 'Got txs');
    }

    return;
  });
});
