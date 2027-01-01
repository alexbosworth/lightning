const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');
const {throws} = require('node:assert').strict;

const {rpcBlindedPathAsPath} = require('./../../lnd_responses');

const makeArgs = overrides => ({
  blinded_hops: [
    {
      blinded_node: Buffer.alloc(33, 1),
      encrypted_data: Buffer.from('0203', 'hex'),
    },
    {
      blinded_node: Buffer.alloc(33, 4),
      encrypted_data: Buffer.from('0506', 'hex'),
    },
  ],
  blinding_point: Buffer.alloc(33, 7),
  introduction_node: Buffer.from(`02${'08'.repeat(32)}`, 'hex'),
  ...overrides,
});

const makeExpected = overrides => ({
  hops: [
    {encrypted_data: '0203', relay_key: '01'.repeat(33)},
    {encrypted_data: '0506', relay_key: '04'.repeat(33)},
  ],
  introduction_edge: undefined,
  introduction_node: `02${'08'.repeat(32)}`,
  key: '07'.repeat(33),
  ...overrides,
});

const tests = [
  {
    args: undefined,
    description: 'An RPC blinded path is required',
    error: 'ExpectedRpcBlindedPathToDerivePath',
  },
  {
    args: makeArgs({blinded_hops: undefined}),
    description: 'Blinded hops are required',
    error: 'ExpectedBlindedHopsArrayToDerivePath',
  },
  {
    args: makeArgs({blinded_hops: [undefined]}),
    description: 'Every blinded hop is required to be present',
    error: 'ExpectedBlindedNodeInBlindedHopsToDerivePath',
  },
  {
    args: makeArgs({blinded_hops: [{encrypted_data: Buffer.alloc(1)}]}),
    description: 'Every blinded hop is required to have a node',
    error: 'ExpectedBlindedNodeInBlindedHopsToDerivePath',
  },
  {
    args: makeArgs({blinded_hops: [{blinded_node: Buffer.alloc(33)}]}),
    description: 'Every blinded hop is required to have encrypted data',
    error: 'ExpectedEncryptedDataInBlindedHopsToDerivePath',
  },
  {
    args: makeArgs({blinding_point: undefined}),
    description: 'A blinding point is required',
    error: 'ExpectedBlindingPointToDerivePath',
  },
  {
    args: makeArgs({introduction_node: undefined}),
    description: 'An introduction node is required',
    error: 'ExpectedIntroductionNodeKeyOrEdgeToDerivePath',
  },
  {
    args: makeArgs({introduction_node: Buffer.alloc(33, 4)}),
    description: 'An introduction node is required to be a public key',
    error: 'ExpectedIntroductionNodeKeyOrEdgeToDerivePath',
  },
  {
    args: makeArgs({introduction_node: Buffer.alloc(9, 2)}),
    description: 'An introduction edge is required to have a direction',
    error: 'ExpectedIntroductionNodeKeyOrEdgeToDerivePath',
  },
  {
    args: makeArgs({}),
    description: 'A path that starts at a node is derived',
    expected: makeExpected({}),
  },
  {
    args: makeArgs({
      introduction_node: Buffer.from('000aae600004d20003', 'hex'),
    }),
    description: 'A path that starts at the lesser node of a channel',
    expected: makeExpected({
      introduction_edge: '700000x1234x3x0',
      introduction_node: undefined,
    }),
  },
  {
    args: makeArgs({
      introduction_node: Buffer.from('010aae600004d20003', 'hex'),
    }),
    description: 'A path that starts at the greater node of a channel',
    expected: makeExpected({
      introduction_edge: '700000x1234x3x1',
      introduction_node: undefined,
    }),
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, () => {
    if (!!error) {
      throws(() => rpcBlindedPathAsPath(args), new Error(error), 'Got error');

      return;
    }

    deepStrictEqual(rpcBlindedPathAsPath(args), expected, 'Got path');

    return;
  });
});
