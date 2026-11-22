const {rejects} = require('node:assert').strict;
const {strictEqual} = require('node:assert').strict;
const test = require('node:test');

const {diffieHellmanComputeSecret} = require('./../../../');

// The derived shared key is the key family and key index that derived it
const deriveSharedKey = ({key_loc}, cbk) => {
  const shared_key = Buffer.from([key_loc.key_family, key_loc.key_index]);

  return cbk(null, {shared_key});
};

const makeArgs = ({override}) => {
  const args = {
    lnd: {signer: {deriveSharedKey}},
    partner_public_key: '00',
  };

  Object.keys(override || {}).forEach(key => args[key] = override[key]);

  return args;
};

const tests = [
  {
    args: makeArgs({override: {lnd: undefined}}),
    description: 'LND is required',
    error: [400, 'ExpectedAuthenticatedLndToComputeSharedSecret'],
  },
  {
    args: makeArgs({override: {partner_public_key: undefined}}),
    description: 'A public key is required',
    error: [400, 'ExpectedHexEncodedPartnerPublicKey'],
  },
  {
    args: makeArgs({
      override: {
        lnd: {
          signer: {
            deriveSharedKey: ({}, cbk) => cbk({
              details: 'unknown service signrpc.Signer',
            }),
          },
        },
      },
    }),
    description: 'Compute secret is not implemented',
    error: [400, 'ExpectedLndWithSupportForDeriveSharedKey'],
  },
  {
    args: makeArgs({
      override: {lnd: {signer: {deriveSharedKey: ({}, cbk) => cbk('err')}}},
    }),
    description: 'Errors are passed back',
    error: [503, 'UnexpetedErrorDerivingSharedKey', {err: 'err'}],
  },
  {
    args: makeArgs({
      override: {lnd: {signer: {deriveSharedKey: ({}, cbk) => cbk()}}},
    }),
    description: 'A result is expected',
    error: [503, 'ExpectedResultOfDeriveSharedKeyRequest'],
  },
  {
    args: makeArgs({
      override: {lnd: {signer: {deriveSharedKey: ({}, cbk) => cbk(null, {})}}},
    }),
    description: 'A shared key is expected',
    error: [503, 'ExpectedSharedKeyBufferInDeriveKeyResponse'],
  },
  {
    args: makeArgs({
      override: {lnd: {signer: {deriveSharedKey: ({}, cbk) => cbk(null, {
        shared_key: Buffer.alloc(0)},
      )}}},
    }),
    description: 'A shared key with length is expected',
    error: [503, 'UnexpectedSharedKeyLengthInDeriveKeyResponse'],
  },
  {
    args: makeArgs({}),
    description: 'Secret is calculated with the node identity key',
    expected: {secret: '0600'},
  },
  {
    args: makeArgs({override: {key_family: 0}}),
    description: 'Secret is calculated with the zero key family',
    expected: {secret: '0000'},
  },
  {
    args: makeArgs({override: {key_family: 3, key_index: 2}}),
    description: 'Secret is calculated with a chosen key',
    expected: {secret: '0302'},
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(diffieHellmanComputeSecret(args), error, 'Got error');
    } else {
      const {secret} = await diffieHellmanComputeSecret(args);

      strictEqual(secret.toString('hex'), expected.secret, 'Got secret');
    }

    return;
  });
});
