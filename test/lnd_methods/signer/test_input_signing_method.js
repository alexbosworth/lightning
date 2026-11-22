const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');

const method = require('./../../../lnd_methods/signer/input_signing_method');

const makeArgs = override => {
  const args = {
    input: {
      root_hash: '00',
      witness_script: '00',
    },
    is_taproot: true,
  };

  Object.keys(override || {}).forEach(key => args[key] = override[key]);

  return args;
};

const tests = [
  {
    args: makeArgs({}),
    description: 'Input signing method is returned for a leaf spend',
    expected: {method: 3},
  },
  {
    args: makeArgs({input: {}, is_taproot: false}),
    description: 'Input signing method is returned for a regular spend',
    expected: {method: 0},
  },
  {
    args: makeArgs({input: {witness_script: '00'}, is_taproot: false}),
    description: 'A v0 input with a witness script is a regular spend',
    expected: {method: 0},
  },
  {
    args: makeArgs({input: {}}),
    description: 'Input signing method is returned for a bip86 spend',
    expected: {method: 1},
  },
  {
    args: makeArgs({input: {root_hash: '00'}}),
    description: 'Input signing method is returned for a top key script spend',
    expected: {method: 2},
  },
];

tests.forEach(({args, description, expected}) => {
  return test(description, (t, end) => {
    const res = method(args);

    deepStrictEqual(res, expected, 'Got expected result');

    return end();
  });
});
