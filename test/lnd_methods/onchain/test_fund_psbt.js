const {deepStrictEqual} = require('node:assert').strict;
const {rejects} = require('node:assert').strict;
const test = require('node:test');

const {fundPsbt} = require('./../../../lnd_methods');

const psbt = '70736274ff01009a020000000258e87a21b56daf0c23be8e7070456c336f7cbaa5c8757924f545887bb2abdd750000000000ffffffff838d0427d0ec650a68aa46bb0b098aea4422c071b2ca78352a077959d07cea1d0100000000ffffffff0270aaf00800000000160014d85c2b71d0060b09c9886aeb815e50991dda124d00e1f5050000000016001400aea9a2e5f0f876a588df5546e8742d1d87008f000000000000000000';
const txId = Buffer.alloc(32).toString('hex');
const unsupported = {details: 'unknown method for service walletrpc.WalletKit'};

const makeLnd = overrides => {
  const res = {
    change_output_index: 0,
    funded_psbt: Buffer.from(psbt, 'hex'),
    locked_utxos: [{
      expiration: 1,
      id: Buffer.alloc(32),
      outpoint: {
        output_index: 0,
        txid_bytes: Buffer.from('75ddabb27b8845f5247975c8a5ba7c6f336c4570708ebe230caf6db5217ae858', 'hex').reverse(),
      },
    }],
  };

  Object.keys(overrides).forEach(k => res[k] = overrides[k]);

  return {wallet: {fundPsbt: (args, cbk) => cbk(null, res)}};
};

const makeArgs = overrides => {
  const args = {
    lnd: makeLnd({}),
    outputs: [{address: 'address', tokens: 1}],
  };

  Object.keys(overrides).forEach(key => args[key] = overrides[key]);

  return args;
};

const makeExpected = overrides => {
  const expected = {
    inputs: [
      {
        lock_expires_at: '1970-01-01T00:00:01.000Z',
        lock_id: '0000000000000000000000000000000000000000000000000000000000000000',
        transaction_id: '75ddabb27b8845f5247975c8a5ba7c6f336c4570708ebe230caf6db5217ae858',
        transaction_vout: 0,
      },
      {
        lock_expires_at: undefined,
        lock_id: undefined,
        transaction_id: '1dea7cd05979072a3578cab271c02244ea8a090bbb46aa680a65ecd027048d83',
        transaction_vout: 1,
      },
    ],
    outputs: [
      {
        is_change: true,
        output_script: '0014d85c2b71d0060b09c9886aeb815e50991dda124d',
        tokens: 149990000,
      },
      {
        is_change: false,
        output_script: '001400aea9a2e5f0f876a588df5546e8742d1d87008f',
        tokens: 100000000,
      },
    ],
    psbt: '70736274ff01009a020000000258e87a21b56daf0c23be8e7070456c336f7cbaa5c8757924f545887bb2abdd750000000000ffffffff838d0427d0ec650a68aa46bb0b098aea4422c071b2ca78352a077959d07cea1d0100000000ffffffff0270aaf00800000000160014d85c2b71d0060b09c9886aeb815e50991dda124d00e1f5050000000016001400aea9a2e5f0f876a588df5546e8742d1d87008f000000000000000000',
  };

  Object.keys(overrides).forEach(k => expected[k] = overrides[k]);

  return expected;
};

// Locks on outputs of the first input transaction, sharing its hash bytes
const makeLocks = ({vouts}) => {
  const [input] = makeExpected({}).inputs;

  const hash = Buffer.from(input.transaction_id, 'hex').reverse();

  return vouts.map(vout => ({
    expiration: 1,
    id: Buffer.alloc(32),
    outpoint: {output_index: vout, txid_bytes: hash},
  }));
};

const tests = [
  {
    args: makeArgs({change_format: 'change_format'}),
    description: 'A valid change format is required',
    error: [400, 'ExpectedKnownChangeFormatToFundPsbt'],
  },
  {
    args: makeArgs({lnd: undefined}),
    description: 'An LND object is required',
    error: [400, 'ExpectedAuthenticatedLndToFundPsbt'],
  },
  {
    args: makeArgs({inputs: []}),
    description: 'Inputs to spend are expected when they are specified',
    error: [400, 'ExpectedInputsToSpendToFundPsbt'],
  },
  {
    args: makeArgs({inputs: false}),
    description: 'Inputs are expected in an array',
    error: [400, 'ExpectedArrayOfInputsToFundPsbt'],
  },
  {
    args: makeArgs({
      inputs: [{transaction_id: txId, transaction_vout: 4294967296}],
    }),
    description: 'Inputs are expected to be valid outpoints',
    error: [400, 'ExpectedValidOutpointsOfInputsToFundPsbt'],
  },
  {
    args: makeArgs({outputs: undefined}),
    description: 'An output or PSBT is required',
    error: [400, 'ExpectedEitherOutputsOrPsbtToFundPsbt'],
  },
  {
    args: makeArgs({outputs: 'outputs'}),
    description: 'Outputs are expected to be an array',
    error: [400, 'ExpectedArrayOfOutputsToFundPsbt'],
  },
  {
    args: makeArgs({psbt: 'psbt'}),
    description: 'Cannot specify both a psbt output and raw outputs',
    error: [400, 'ExpectedOnlyOutputsOrPsbtToFundPsbt'],
  },
  {
    args: makeArgs({
      outputs: [{address: 'a', tokens: 1000}, {address: 'a', tokens: 2000}],
    }),
    description: 'An address is expected to only be in the outputs once',
    error: [400, 'UnexpectedDuplicateAddressToFundPsbt'],
  },
  {
    args: makeArgs({outputs: [{address: 'address', tokens: 1000000.5}]}),
    description: 'Output amounts are expected to be whole numbers',
    error: [400, 'ExpectedWholeNumberAmountsToFundPsbt'],
  },
  {
    args: makeArgs({
      lnd: {wallet: {fundPsbt: (req, cbk) => cbk(req.raw.outputs)}},
      outputs: [{address: 'a', tokens: 1000000}, {address: 'b', tokens: '2'}],
    }),
    description: 'Output amounts are sent unchanged',
    error: [
      503,
      'UnexpectedErrorFundingTransaction',
      {err: {a: '1000000', b: '2'}},
    ],
  },
  {
    args: makeArgs({
      inputs: [{transaction_id: txId, transaction_vout: 0}],
      outputs: undefined,
      psbt: '00',
    }),
    description: 'Cannot specify both a psbt and raw inputs',
    error: [400, 'ExpectedOnlyInputsOrPsbtToFundPsbt'],
  },
  {
    args: makeArgs({
      lnd: {wallet: {fundPsbt: ({psbt}, cbk) => cbk(psbt.toString('hex'))}},
      outputs: undefined,
      psbt: '00',
    }),
    description: 'A psbt can be specified without raw inputs',
    error: [503, 'UnexpectedErrorFundingTransaction', {err: '00'}],
  },
  {
    args: makeArgs({fee_mtokens_per_vbyte: 1, fee_tokens_per_vbyte: 1}),
    description: 'Only one of fee mtokens and fee tokens can be set',
    error: [400, 'ExpectedEitherFeeMtokensOrTokensPerVbyteNotBoth'],
  },
  {
    args: makeArgs({fee_mtokens_per_vbyte: 1.5}),
    description: 'Fee mtokens are expected to be a positive integer',
    error: [400, 'ExpectedPositiveFeeMtokensPerVbyteToFundPsbt'],
  },
  {
    args: makeArgs({fee_tokens_per_vbyte: '12.345678901'}),
    description: 'A string of a fee rate is expected to be a whole number',
    error: [400, 'ExpectedValidFeeTokensPerVbyteToFundPsbt'],
  },
  {
    args: makeArgs({
      fee_mtokens_per_vbyte: 5001,
      lnd: {wallet: {fundPsbt: (req, cbk) => cbk(req.sat_per_kw)}},
    }),
    description: 'A fee mtokens rate is sent rounded up to tokens per kw',
    error: [503, 'UnexpectedErrorFundingTransaction', {err: 1251}],
  },
  {
    args: makeArgs({
      fee_tokens_per_vbyte: 5.001,
      lnd: {wallet: {fundPsbt: (req, cbk) => cbk(req.sat_per_kw)}},
    }),
    description: 'A fractional fee rate is sent rounded up to tokens per kw',
    error: [503, 'UnexpectedErrorFundingTransaction', {err: 1251}],
  },
  {
    args: makeArgs({
      fee_tokens_per_vbyte: 5,
      lnd: {wallet: {fundPsbt: (req, cbk) => cbk(req.sat_per_vbyte)}},
    }),
    description: 'A whole fee rate is sent as tokens per vbyte',
    error: [503, 'UnexpectedErrorFundingTransaction', {err: 5}],
  },
  {
    args: makeArgs({lnd: {wallet: {fundPsbt: ({}, cbk) => cbk('err')}}}),
    description: 'Errors funding are passed back',
    error: [503, 'UnexpectedErrorFundingTransaction', {err: 'err'}],
  },
  {
    args: makeArgs({lnd: {wallet: {fundPsbt: ({}, cbk) => cbk(unsupported)}}}),
    description: 'Unsupported error is passed back',
    error: [501, 'FundPsbtMethodNotSupported'],
  },
  {
    args: makeArgs({lnd: {wallet: {fundPsbt: ({}, cbk) => cbk()}}}),
    description: 'A response is expected',
    error: [503, 'ExpectedResultOfTransactionFunding'],
  },
  {
    args: makeArgs({lnd: makeLnd({funded_psbt: undefined})}),
    description: 'A funded PSBT is expected in the response',
    error: [503, 'ExpectedFundedTransactionPsbt'],
  },
  {
    args: makeArgs({lnd: makeLnd({change_output_index: undefined})}),
    description: 'Change output index is expected in the response',
    error: [503, 'ExpectedFundingChangeOutputIndexNumber'],
  },
  {
    args: makeArgs({lnd: makeLnd({locked_utxos: undefined})}),
    description: 'Locked UTXOs are in the response',
    error: [503, 'ExpectedArrayOfUtxoLocksForFundedTransaction'],
  },
  {
    args: makeArgs({lnd: makeLnd({locked_utxos: [null]})}),
    description: 'Non empty locked UTXOs are in the response',
    error: [503, 'ExpectedNonEmptyLockedUtxosForFundedPsbt'],
  },
  {
    args: makeArgs({lnd: makeLnd({locked_utxos: [{}]})}),
    description: 'UTXOs are expected to have outpoints',
    error: [503, 'ExpectedOutpointInLockedUtxosForFundedPsbt'],
  },
  {
    args: makeArgs({lnd: makeLnd({funded_psbt: Buffer.alloc(1)})}),
    description: 'A valid PSBT is expected',
    error: [503, 'FailedToDecodePsbtInFundPsbtResponse'],
  },
  {
    args: makeArgs({}),
    description: 'PSBT funding is executed',
    expected: makeExpected({}),
  },
  {
    args: makeArgs({min_confirmations: 0}),
    description: 'PSBT funding is executed with min confs specified',
    expected: makeExpected({}),
  },
  {
    args: makeArgs({psbt, fee_tokens_per_vbyte: 1, outputs: undefined}),
    description: 'PSBT funding can specify fee rate and use a PSBT',
    expected: makeExpected({}),
  },
  {
    args: makeArgs({target_confirmations: 1}),
    description: 'PSBT funding can specify conf target',
    expected: makeExpected({}),
  },
  {
    args: makeArgs({
      inputs: [{
        transaction_id: Buffer.alloc(32).toString('hex'),
        transaction_vout: 0,
      }],
    }),
    description: 'PSBT funding can specify conf target',
    expected: makeExpected({}),
  },
  {
    args: makeArgs({utxo_selection: 'largest'}),
    description: 'PSBT funding can select largest coins',
    expected: makeExpected({}),
  },
  {
    args: makeArgs({
      // The lock on the input is read after its hash was already read once
      lnd: makeLnd({locked_utxos: makeLocks({vouts: [2, 0]})}),
    }),
    description: 'A lock transaction hash is not reversed in place',
    expected: makeExpected({}),
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(fundPsbt(args), error, 'Got error');
    } else {
      const got = await fundPsbt(args);

      deepStrictEqual(got, expected, 'Got expected result');
    }

    return;
  });
});
