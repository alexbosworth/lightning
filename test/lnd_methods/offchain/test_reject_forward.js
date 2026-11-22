const {deepStrictEqual} = require('node:assert').strict;
const EventEmitter = require('node:events');
const test = require('node:test');

const {hopFailure} = require('./../../../lnd_requests');
const method = require('./../../../lnd_methods/offchain/reject_forward');
const {paymentOnion} = require('./../fixtures');

const [finalSecret] = paymentOnion.secrets.slice().reverse();
const circuitKey = {chan_id: '1', htlc_id: '0'};
const emptyHash = Buffer.alloc(32).toString('hex');
const fail = {action: 'FAIL', incoming_circuit_key: circuitKey};
const lookup = 'blocks';
const {secrets} = paymentOnion;

// Arguments to reject a forward of the final hop onion as the final hop
const makeArgs = overrides => {
  const args = {
    failure_authentication: [finalSecret],
    hash: paymentOnion.hash,
    incoming_circuit_key: circuitKey,
    onion: paymentOnion.final_onion,
  };

  Object.keys(overrides).forEach(key => args[key] = overrides[key]);

  return args;
};

// The write that fails a forward as this node with a failure code
const failedWith = code => {
  return {...fail, failure_code: code, failure_message: undefined};
};

// The write that fails a forward of the final hop onion as a further hop
const failedAs = overrides => {
  const {failure_message} = hopFailure({
    hash: paymentOnion.hash,
    onion: paymentOnion.final_onion,
    secrets: [finalSecret],
    ...overrides,
  });

  return {...fail, failure_message, failure_code: undefined};
};

// Reject a forward against a mock LND, noting the error, lookups and writes
const rejection = async ({args, ...scenario}) => {
  const blocks = new EventEmitter();
  const lookups = [];
  const writes = [];

  blocks.cancel = () => {};

  // The current block is announced when subscribing to blocks
  const lnd = {
    chain: {
      [scenario.blocks_method || 'registerBlockEpochNtfn']: () => {
        lookups.push(lookup);

        setImmediate(() => {
          // A failing lookup errors instead of announcing the current block
          if (!!scenario.is_lookup_failing) {
            return blocks.emit('error', new Error('BlocksUnavailable'));
          }

          return blocks.emit('data', {
            hash: Buffer.alloc(32),
            height: scenario.lookup_height || 9e5,
          });
        });

        return blocks;
      },
    },
    default: {getInfo: ({}, cbk) => cbk('err')},
  };

  // A write fails to send in a case with a write error
  const subscription = {
    write: (write, cbk) => {
      writes.push(write);

      return cbk(scenario.write_error);
    },
  };

  const rejecting = method({...args, lnd, subscription});

  const error = await rejecting.then(() => undefined, err => err);

  return {error, lookups, writes};
};

const tests = [
  {
    args: makeArgs({failure_authentication: finalSecret}),
    description: 'Failure authentication is a list of shared secrets',
    error: [400, 'ExpectedFailureAuthenticationToRejectForward'],
  },
  {
    args: makeArgs({failure_authentication: []}),
    description: 'Failure authentication has at least one shared secret',
    error: [400, 'ExpectedNonEmptyAuthenticationToRejectForward'],
  },
  {
    args: makeArgs({failure_authentication: ['00']}),
    description: 'Failure authentication shared secrets are 32 bytes',
    error: [400, 'ExpectedHexAuthenticationSecretsToRejectForward'],
  },
  {
    args: makeArgs({failure_height: -1}),
    description: 'A failure height must be a block height',
    error: [400, 'ExpectedFailureHeightToRejectForward'],
  },
  {
    args: makeArgs({
      failure_authentication: undefined,
      failure_reason: 'mpp_timeout',
    }),
    description: 'Failing as this node takes a failure code reason',
    error: [400, 'ExpectedKnownFailureCodeReasonToRejectForward'],
  },
  {
    args: makeArgs({
      failure_authentication: undefined,
      failure_reason: 'toString',
    }),
    description: 'A failure code reason is not an object property',
    error: [400, 'ExpectedKnownFailureCodeReasonToRejectForward'],
  },
  {
    args: makeArgs({failure_authentication: undefined, failure_height: 1}),
    description: 'A failure height is only for an authenticated failure',
    error: [400, 'UnexpectedHeightForFailureCodeToRejectForward'],
  },
  {
    args: makeArgs({onion: undefined}),
    description: 'An authenticated failure requires the forward onion',
    error: [503, 'ExpectedForwardOnionToRejectForward'],
  },
  {
    args: makeArgs({failure_reason: 'channel_disabled'}),
    description: 'A failure reason must be a known hop failure',
    error: [400, 'ExpectedKnownFailureReasonToRejectForward'],
  },
  {
    args: makeArgs({failure_reason: ''}),
    description: 'An empty failure reason is not the default failure reason',
    error: [400, 'ExpectedKnownFailureReasonToRejectForward'],
  },
  {
    args: makeArgs({failure_height: 800000, failure_reason: 'mpp_timeout'}),
    description: 'A failure height is only for unknown payment failures',
    error: [400, 'UnexpectedFailureHeightToRejectForward'],
  },
  {
    args: makeArgs({failure_height: 800000, onion: '00'}),
    description: 'A forward onion that cannot be checked is unexpected',
    error: [
      503,
      'UnexpectedErrorCreatingHopFailure',
      {
        err: new Error('ExpectedPaymentOnionPacketSizeToDecryptPaymentOnion'),
      },
    ],
  },
  {
    args: makeArgs({
      failure_reason: 'mpp_timeout',
      onion: `01${paymentOnion.final_onion.slice(2)}`,
    }),
    description: 'An authenticated failure requires a decodable onion',
    error: [503, 'ExpectedDecodableForwardOnionToRejectForward'],
  },
  {
    args: makeArgs({failure_authentication: [emptyHash]}),
    description: 'The shared secrets are checked before looking up the height',
    error: [400, 'ExpectedFailureAuthenticationMatchingOnionToRejectForward'],
  },
  {
    args: makeArgs({failure_height: 800000, hash: emptyHash}),
    description: 'Shared secrets for another payment hash are not accepted',
    error: [400, 'ExpectedFailureAuthenticationMatchingOnionToRejectForward'],
  },
  {
    args: makeArgs({
      failure_authentication: secrets.concat(finalSecret),
      onion: paymentOnion.onion,
    }),
    description: 'Failure authentication cannot go past the final hop',
    error: [400, 'UnexpectedFailureAuthenticationPastFinalHopToRejectForward'],
  },
  {
    args: makeArgs({
      failure_authentication: secrets.slice(0, 1),
      onion: paymentOnion.onion,
    }),
    description: 'A hop that is not the final hop needs a failure reason',
    error: [400, 'ExpectedFailureReasonToRejectAsIntermediateHop'],
  },
  {
    args: makeArgs({
      failure_authentication: secrets.slice(0, 1),
      failure_reason: 'mpp_timeout',
      onion: paymentOnion.onion,
    }),
    description: 'An MPP timeout is only from the final hop',
    error: [400, 'ExpectedFinalHopForFailureReasonToRejectForward'],
  },
  {
    args: makeArgs({}),
    description: 'A failure to look up the current height is an error',
    error: [503, 'GetWalletInfoErr', {err: 'err'}],
    expected: {lookups: [lookup]},
    is_lookup_failing: true,
  },
  {
    args: makeArgs({}),
    blocks_method: 'unsupported',
    description: 'The height is looked up without a block subscription',
    error: [503, 'GetWalletInfoErr', {err: 'err'}],
  },
  {
    args: makeArgs({failure_height: 800000}),
    description: 'A rejection that is not sent is an error',
    error: [503, 'UnexpectedErrorRejectingForward', {err: 'err'}],
    expected: {writes: [failedAs({height: 800000})]},
    write_error: 'err',
  },
  {
    args: makeArgs({}),
    description: 'A looked up height that cannot be reported is unexpected',
    error: [
      503,
      'UnexpectedErrorCreatingHopFailure',
      {err: new Error('ExpectedUnknownPaymentHeightForHopFailure')},
    ],
    expected: {lookups: [lookup]},
    lookup_height: -1,
  },
  {
    args: makeArgs({failure_authentication: undefined}),
    description: 'A forward is failed as this node with a failure code',
    expected: {writes: [failedWith('TEMPORARY_CHANNEL_FAILURE')]},
  },
  {
    args: makeArgs({
      failure_authentication: undefined,
      failure_reason: 'invalid_onion_hmac',
    }),
    description: 'A forward is failed as this node with a chosen code',
    expected: {writes: [failedWith('INVALID_ONION_HMAC')]},
  },
  {
    args: makeArgs({failure_height: 800000}),
    description: 'A forward is rejected with an unknown payment failure',
    expected: {writes: [failedAs({height: 800000})]},
  },
  {
    args: makeArgs({}),
    description: 'An unknown payment failure uses the current height',
    expected: {lookups: [lookup], writes: [failedAs({height: 9e5})]},
  },
  {
    args: makeArgs({failure_height: 0}),
    description: 'An unknown payment failure can report a zero height',
    expected: {writes: [failedAs({height: 0})]},
  },
  {
    args: makeArgs({
      failure_authentication: [finalSecret.toUpperCase()],
      failure_height: 800000,
    }),
    description: 'An uppercase shared secret is a shared secret',
    expected: {writes: [failedAs({height: 800000})]},
  },
  {
    args: makeArgs({failure_reason: 'mpp_timeout'}),
    description: 'A forward is rejected with an MPP timeout failure',
    expected: {writes: [failedAs({reason: 'mpp_timeout'})]},
  },
  {
    args: makeArgs({failure_reason: 'permanent_node_failure'}),
    description: 'A forward is rejected with a permanent node failure',
    expected: {writes: [failedAs({reason: 'permanent_node_failure'})]},
  },
  {
    args: makeArgs({
      failure_authentication: secrets.slice(0, 2),
      failure_reason: 'temporary_node_failure',
      onion: paymentOnion.onion,
    }),
    description: 'A forward is rejected as a hop that is not the final hop',
    expected: {
      writes: [failedAs({
        onion: paymentOnion.onion,
        reason: 'temporary_node_failure',
        secrets: secrets.slice(0, 2),
      })],
    },
  },
  {
    args: makeArgs({
      failure_authentication: secrets,
      onion: paymentOnion.onion,
    }),
    description: 'A forward is rejected as the final hop through each hop',
    expected: {
      lookups: [lookup],
      writes: [failedAs({secrets, height: 9e5, onion: paymentOnion.onion})],
    },
  },
];

tests.forEach(({args, description, error, expected, ...scenario}) => {
  return test(description, async () => {
    const got = await rejection({args, ...scenario});

    deepStrictEqual(got, {error, lookups: [], writes: [], ...expected}, 'Got');

    return;
  });
});
