const {deepStrictEqual} = require('node:assert').strict;
const {rejects} = require('node:assert').strict;
const test = require('node:test');

const {signTransaction} = require('./../../../');

// Every v1 output script is 5120 then the 32 byte output key
const p2tr = `5120${'00'.repeat(32)}`;

// A v0 script hash can contain 5120 without being a v1 output script
const p2wsh = `0020${'5120'.padEnd(64, '0')}`;

// Requests to sign are recorded on the LND object
const makeLnd = (err, res) => {
  const lnd = {
    requests: [],
    signer: {
      signOutputRaw: (req, cbk) => {
        lnd.requests.push(req);

        return cbk(err, res);
      },
    },
  };

  return lnd;
};

// The signing methods and previous output values of each sign request
const signing = requests => requests.map(n => ({
  methods: n.sign_descs.map(desc => desc.sign_method),
  prev_outputs: (n.prev_outputs || []).map(output => output.value),
}));

// An input to sign that spends an output script, valued as its index plus one
const spend = (script, vin) => ({
  key_family: 0,
  key_index: 0,
  output_script: script,
  output_tokens: (vin || Number()) + 1,
  sighash: 1,
  vin: vin || Number(),
});

const makeArgs = ({override}) => {
  const args = {
    inputs: [{
      key_family: 0,
      key_index: 0,
      output_script: '00',
      output_tokens: 1,
      sighash: 1,
      vin: 0,
      witness_script: '00',
    }],
    lnd: makeLnd(null, {raw_sigs: [Buffer.alloc(1)]}),
    transaction: '00',
  };

  Object.keys(override || {}).forEach(key => args[key] = override[key]);

  return args;
};

const tests = [
  {
    args: makeArgs({override: {inputs: undefined}}),
    description: 'Inputs are required',
    error: [400, 'ExpectedInputsToSignTransaction'],
  },
  {
    args: makeArgs({override: {inputs: []}}),
    description: 'Inputs are required',
    error: [400, 'ExpectedInputsToSignTransaction'],
  },
  {
    args: makeArgs({override: {lnd: undefined}}),
    description: 'LND is required',
    error: [400, 'ExpectedAuthenticatedLndToSignTransaction'],
  },
  {
    args: makeArgs({override: {transaction: undefined}}),
    description: 'A transaction to sign is required',
    error: [400, 'ExpectedUnsignedTransactionToSign'],
  },
  {
    args: makeArgs({override: {lnd: makeLnd({message: '12 UNIMPLEMENTED: unknown service signrpc.Signer'})}}),
    description: 'Unsupported error is returned',
    error: [400, 'ExpectedLndBuiltWithSignerRpcBuildTag'],
  },
  {
    args: makeArgs({override: {lnd: makeLnd('err')}}),
    description: 'Unexpected error is returned',
    error: [503, 'UnexpectedErrorWhenSigning', {err: 'err'}],
  },
  {
    args: makeArgs({override: {lnd: makeLnd()}}),
    description: 'A non empty response is expected',
    error: [503, 'UnexpectedEmptyResponseWhenSigning'],
  },
  {
    args: makeArgs({override: {lnd: makeLnd(null, {})}}),
    description: 'A raw sigs array is expected',
    error: [503, 'ExpectedSignaturesInSignatureResponse'],
  },
  {
    args: makeArgs({override: {lnd: makeLnd(null, {raw_sigs: []})}}),
    description: 'A non-empty raw sigs array is expected',
    error: [503, 'ExpectedSignaturesInSignatureResponse'],
  },
  {
    args: makeArgs({override: {lnd: makeLnd(null, {raw_sigs: ['']})}}),
    description: 'Buffers in raw sigs array are expected',
    error: [503, 'ExpectedSignatureBuffersInSignResponse'],
  },
  {
    args: makeArgs({}),
    description: 'A transaction is signed',
    expected: {requests: [{methods: [0], prev_outputs: []}], signature: '00'},
  },
  {
    args: makeArgs({override: {inputs: [spend(p2tr)]}}),
    description: 'A taproot tx is signed',
    expected: {requests: [{methods: [1], prev_outputs: [1]}], signature: '00'},
  },
  {
    args: makeArgs({
      override: {inputs: [{...spend(p2wsh), witness_script: '00'}]},
    }),
    description: 'A v0 script hash containing 5120 is not a taproot spend',
    expected: {requests: [{methods: [0], prev_outputs: []}], signature: '00'},
  },
  {
    args: makeArgs({
      override: {
        inputs: [{...spend(p2wsh), witness_script: '00'}, spend(p2tr, 1)],
      },
    }),
    description: 'A v0 input is signed as v0 next to a taproot input',
    expected: {
      requests: [{methods: [0, 1], prev_outputs: [1, 2]}],
      signature: '00',
    },
  },
  {
    args: makeArgs({
      override: {
        inputs: [spend(p2tr, 1), {...spend(p2wsh), witness_script: '00'}],
      },
    }),
    description: 'Previous outputs are in the order of transaction inputs',
    expected: {
      requests: [{methods: [1, 0], prev_outputs: [1, 2]}],
      signature: '00',
    },
  },
  {
    args: makeArgs({
      override: {
        inputs: [spend(p2tr, 1)],
        spending: [{output_script: p2wsh, output_tokens: 5}],
      },
    }),
    description: 'Spends of inputs not signed fill in the other positions',
    expected: {
      requests: [{methods: [1], prev_outputs: [5, 2]}],
      signature: '00',
    },
  },
  {
    args: makeArgs({override: {inputs: [spend(p2tr, 1)]}}),
    description: 'Every input of a taproot signature has a spent output',
    error: [400, 'ExpectedSpendingForEveryInputToSignTaproot'],
  },
  {
    args: makeArgs({override: {inputs: [spend(p2tr), spend(p2tr)]}}),
    description: 'Each input to sign for taproot is at its own position',
    error: [400, 'ExpectedSpendingForEveryInputToSignTaproot'],
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(signTransaction(args), error, 'Got expected error');
    } else {
      const {signatures} = await signTransaction(args);

      const [signature] = signatures;

      deepStrictEqual(
        {signature, requests: signing(args.lnd.requests)},
        expected,
        'Got expected signature'
      );
    }

    return;
  });
});
