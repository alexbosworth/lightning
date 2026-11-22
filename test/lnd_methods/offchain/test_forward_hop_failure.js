const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');
const {throws} = require('node:assert').strict;

const method = require('./../../../lnd_methods/offchain/forward_hop_failure');
const {paymentOnion} = require('./../fixtures');

const [finalSecret] = paymentOnion.secrets.slice().reverse();

const tests = [
  {
    args: {
      hash: paymentOnion.hash,
      onion: paymentOnion.final_onion,
      reason: 'channel_disabled',
      secrets: [finalSecret],
    },
    description: 'A hop failure error is mapped to a rejection error',
    error: [400, 'ExpectedKnownFailureReasonToRejectForward'],
  },
  {
    args: {
      hash: paymentOnion.hash,
      onion: '00',
      reason: 'mpp_timeout',
      secrets: [finalSecret],
    },
    description: 'An unexpected hop failure error is an unexpected error',
    error: [503, 'UnexpectedErrorCreatingHopFailure'],
  },
  {
    args: {
      hash: paymentOnion.hash,
      onion: paymentOnion.final_onion,
      reason: 'mpp_timeout',
      secrets: [finalSecret],
    },
    description: 'A hop failure is made',
    expected: {length: 292, reason: 'mpp_timeout'},
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, (t, end) => {
    if (!!error) {
      throws(() => method(args), err => {
        const [code, message] = err;

        deepStrictEqual([code, message], error, 'Got expected error');

        return true;
      });

      return end();
    }

    const {failure_message, reason} = method(args);

    deepStrictEqual(
      {reason, length: failure_message.length},
      expected,
      'Got hop failure'
    );

    return end();
  });
});
