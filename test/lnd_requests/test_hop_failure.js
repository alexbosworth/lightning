const {createCipheriv} = require('node:crypto');
const {createHmac} = require('node:crypto');
const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');
const {throws} = require('node:assert').strict;

const {hopFailure} = require('./../../lnd_requests');
const {paymentOnion} = require('./../lnd_methods/fixtures');

const {hash, onion, secrets} = paymentOnion;

const [finalSecret] = secrets.slice().reverse();
const finalOnion = paymentOnion.final_onion;
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
const xor = (a, b) => Buffer.from(a.map((byte, i) => byte ^ b[i]));

// The sender removes each hop layer and checks the erring hop HMAC
const asSender = ({failure, sharedSecrets}) => {
  const packet = sharedSecrets.reduce((packet, secret) => {
    const ammag = hmac('ammag', Buffer.from(secret, 'hex'));
    const cipher = createCipheriv('chacha20', ammag, Buffer.alloc(16));

    return xor(packet, cipher.update(Buffer.alloc(packet.length)));
  },
  failure);

  const [erring] = sharedSecrets.slice().reverse();

  const payload = packet.subarray(32);

  const length = payload.readUInt16BE();

  const um = hmac('um', Buffer.from(erring, 'hex'));

  return {
    is_authentic: hmac(um, payload).equals(packet.subarray(0, 32)),
    length: failure.length,
    message: payload.subarray(2, 2 + length).toString('hex'),
  };
};

const tests = [
  {
    args: {onion, secrets, reason: 'temporary_node_failure'},
    description: 'A payment hash is expected',
    error: 'ExpectedPaymentHashForHopFailure',
  },
  {
    args: {hash, secrets, reason: 'temporary_node_failure'},
    description: 'The received onion is expected',
    error: 'ExpectedReceivedOnionForHopFailure',
  },
  {
    args: {hash, onion, secrets, reason: 'channel_disabled'},
    description: 'A known failure reason is expected',
    error: 'ExpectedKnownFailureReasonForHopFailure',
  },
  {
    args: {hash, onion, secrets, reason: 'constructor'},
    description: 'A failure reason is not an object property',
    error: 'ExpectedKnownFailureReasonForHopFailure',
  },
  {
    args: {hash, onion, reason: 'temporary_node_failure'},
    description: 'Onion shared secrets are expected',
    error: 'ExpectedOnionSharedSecretsForHopFailure',
  },
  {
    args: {hash, onion, reason: 'temporary_node_failure', secrets: []},
    description: 'At least one onion shared secret is expected',
    error: 'ExpectedOnionSharedSecretsForHopFailure',
  },
  {
    args: {hash, onion, reason: 'temporary_node_failure', secrets: ['00']},
    description: 'An onion shared secret is 32 bytes',
    error: 'ExpectedOnionSharedSecretsForHopFailure',
  },
  {
    args: {hash, onion: finalOnion, reason: 'mpp_timeout', secrets: [hash]},
    description: 'An onion shared secret must match its onion layer',
    error: 'ExpectedSecretMatchingOnionToFindErringHop',
  },
  {
    args: {
      hash,
      onion,
      reason: 'temporary_node_failure',
      secrets: secrets.concat(finalSecret),
    },
    description: 'An onion shared secret cannot follow the final hop',
    error: 'UnexpectedSecretAfterFinalHopToFindErringHop',
  },
  {
    args: {
      hash,
      onion: `01${finalOnion.slice(2)}`,
      reason: 'mpp_timeout',
      secrets: [finalSecret],
    },
    description: 'The received onion must have a supported version',
    error: 'ExpectedDecodableOnionToFindErringHop',
  },
  {
    args: {
      hash,
      onion: `${finalOnion.slice(0, 2)}05${finalOnion.slice(4)}`,
      reason: 'mpp_timeout',
      secrets: [finalSecret],
    },
    description: 'The received onion must have a valid ephemeral key',
    error: 'ExpectedDecodableOnionToFindErringHop',
  },
  {
    args: {
      hash,
      onion: paymentOnion.reserved_length_final_onion,
      reason: 'mpp_timeout',
      secrets: [finalSecret],
    },
    description: 'The erring hop onion payload must be decodable',
    error: 'ExpectedDecodableOnionToFindErringHop',
  },
  {
    args: {hash, onion: '00', reason: 'mpp_timeout', secrets: [finalSecret]},
    description: 'A received onion that is not an onion is an error',
    error: 'ExpectedPaymentOnionPacketSizeToDecryptPaymentOnion',
  },
  {
    args: {hash, onion, secrets: secrets.slice(0, 1)},
    description: 'A hop that is not the final hop needs a failure reason',
    error: 'ExpectedFailureReasonForIntermediateHopFailure',
  },
  {
    args: {hash, onion, reason: 'mpp_timeout', secrets: secrets.slice(0, 1)},
    description: 'An MPP timeout is only from the final hop',
    error: 'ExpectedFinalErringHopWithReasonForHopFailure',
  },
  {
    args: {
      hash,
      onion,
      height: 800000,
      reason: 'unknown_payment_hash',
      secrets: secrets.slice(0, 2),
    },
    description: 'An unknown payment hash is only from the final hop',
    error: 'ExpectedFinalErringHopWithReasonForHopFailure',
  },
  {
    args: {
      hash,
      height: 800000,
      onion: finalOnion,
      reason: 'mpp_timeout',
      secrets: [finalSecret],
    },
    description: 'A block height is only for an unknown payment failure',
    error: 'UnexpectedBlockHeightForHopFailure',
  },
  {
    args: {hash, onion: finalOnion, secrets: [finalSecret]},
    description: 'A block height is expected for an unknown payment failure',
    error: 'ExpectedUnknownPaymentHeightForHopFailure',
  },
  {
    args: {hash, height: 800000, onion: finalOnion, secrets: [finalSecret]},
    description: 'The final hop fails with an unknown payment by default',
    expected: {
      message: '400f0000000000002710000c3500',
      reason: 'unknown_payment_hash',
      shared_secrets: [finalSecret],
    },
  },
  {
    args: {
      hash,
      onion: finalOnion,
      reason: 'mpp_timeout',
      secrets: [finalSecret],
    },
    description: 'An MPP timeout failure is encrypted by the final hop',
    expected: {
      message: '0017',
      reason: 'mpp_timeout',
      shared_secrets: [finalSecret],
    },
  },
  {
    args: {
      hash,
      onion: finalOnion,
      reason: 'permanent_node_failure',
      secrets: [finalSecret],
    },
    description: 'A permanent node failure is encrypted by the final hop',
    expected: {
      message: '6002',
      reason: 'permanent_node_failure',
      shared_secrets: [finalSecret],
    },
  },
  {
    args: {hash, onion, secrets, reason: 'temporary_node_failure'},
    description: 'A failure is encrypted through each hop to the final hop',
    expected: {
      message: '2002',
      reason: 'temporary_node_failure',
      shared_secrets: secrets,
    },
  },
  {
    args: {
      hash,
      onion,
      reason: 'temporary_node_failure',
      secrets: secrets.slice(0, 2),
    },
    description: 'A failure is encrypted by a hop that is not the final hop',
    expected: {
      message: '2002',
      reason: 'temporary_node_failure',
      shared_secrets: secrets.slice(0, 2),
    },
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, (t, end) => {
    if (!!error) {
      throws(() => hopFailure(args), new Error(error), 'Got error');

      return end();
    }

    const {failure_message, reason} = hopFailure(args);

    const got = asSender({
      failure: failure_message,
      sharedSecrets: expected.shared_secrets,
    });

    deepStrictEqual(
      {...got, reason},
      {
        is_authentic: true,
        length: 292,
        message: expected.message,
        reason: expected.reason,
      },
      'Got expected failure'
    );

    return end();
  });
});
