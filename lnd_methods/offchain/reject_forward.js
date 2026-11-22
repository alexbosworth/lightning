const asyncAuto = require('async/auto');
const asyncify = require('async/asyncify');
const {returnResult} = require('asyncjs-util');

const failureCodes = require('./forward_failure_codes');
const forwardHopFailure = require('./forward_hop_failure');
const {forwardPaymentActions} = require('./payment_states');
const {getHeight} = require('./../generic');

const defaultFailureReason = 'temporary_channel_failure';
const {isArray} = Array;
const isAuthenticated = args => args.failure_authentication !== undefined;
const isHeight = n => isSafeInteger(n) && n >= 0 && n <= 0xffffffff;
const {isSafeInteger} = Number;
const isSecret = n => !!n && /^[0-9A-F]{64}$/i.test(n);
const {keys} = Object;
const unknownPayment = 'unknown_payment_hash';

/** Reject a forward request with a chosen failure

  Without `failure_authentication` the forward fails as the intercepting node
  with a failure code. With it, the failure is authenticated as coming from
  the last hop of the shared secrets.

  {
    [failure_authentication]: [<Hop Onion Shared Secret Hex String>]
    [failure_height]: <Unknown Payment Hash Failure Block Height Number>
    [failure_reason]: <Failure Reason String>
    hash: <Payment Hash Hex String>
    incoming_circuit_key: {
      chan_id: <Numeric Channel Id String>
      htlc_id: <Channel HTLC Index Number String>
    }
    lnd: <Authenticated LND API Object>
    [onion]: <Hex Serialized Next-Hop Onion Packet To Forward String>
    subscription: <HTLC Interceptor Subscription Object>
  }

  @returns via cbk or Promise
*/
module.exports = (args, cbk) => {
  return new Promise((resolve, reject) => {
    return asyncAuto({
      // Check arguments
      validate: cbk => {
        const secrets = args.failure_authentication;

        if (isAuthenticated(args) && !isArray(secrets)) {
          return cbk([400, 'ExpectedFailureAuthenticationToRejectForward']);
        }

        if (isAuthenticated(args) && !secrets.length) {
          return cbk([400, 'ExpectedNonEmptyAuthenticationToRejectForward']);
        }

        if (isAuthenticated(args) && !secrets.every(isSecret)) {
          return cbk([400, 'ExpectedHexAuthenticationSecretsToRejectForward']);
        }

        const height = args.failure_height;

        if (height !== undefined && !isHeight(height)) {
          return cbk([400, 'ExpectedFailureHeightToRejectForward']);
        }

        // Exit early when failing as the intercepting node with a code
        if (!isAuthenticated(args)) {
          const reason = args.failure_reason || defaultFailureReason;

          if (!keys(failureCodes).includes(reason)) {
            return cbk([400, 'ExpectedKnownFailureCodeReasonToRejectForward']);
          }

          if (height !== undefined) {
            return cbk([400, 'UnexpectedHeightForFailureCodeToRejectForward']);
          }

          return cbk();
        }

        if (!args.onion) {
          return cbk([503, 'ExpectedForwardOnionToRejectForward']);
        }

        return cbk();
      },

      // Make the failure first to check the secrets before any height lookup
      checkFailure: ['validate', asyncify(({}) => {
        // Exit early when there is no authenticated failure to make
        if (!isAuthenticated(args)) {
          return;
        }

        const height = args.failure_height;
        const reason = args.failure_reason;

        // A failure that can be an unknown payment uses a placeholder height
        const isPlaceholder = !reason || reason === unknownPayment;

        return forwardHopFailure({
          reason,
          hash: args.hash,
          height: isPlaceholder && height === undefined ? Number() : height,
          onion: args.onion,
          secrets: args.failure_authentication,
        });
      })],

      // Get the current height to report when the height is not specified
      getHeight: ['checkFailure', ({checkFailure}, cbk) => {
        // Exit early when there is no authenticated failure
        if (!checkFailure) {
          return cbk();
        }

        // Exit early when the failure does not need a looked up height
        if (checkFailure.reason !== unknownPayment) {
          return cbk();
        }

        // Exit early when the failure reports the specified height
        if (args.failure_height !== undefined) {
          return cbk();
        }

        return getHeight({lnd: args.lnd}, cbk);
      }],

      // Failure code to fail the forward as the intercepting node with
      failureCode: ['validate', ({}, cbk) => {
        // Exit early when the failure is authenticated as a further hop
        if (isAuthenticated(args)) {
          return cbk();
        }

        const reason = args.failure_reason || defaultFailureReason;

        return cbk(null, failureCodes[reason]);
      }],

      // Encrypted failure to fail the forward as a further hop with
      failureMessage: [
        'checkFailure',
        'getHeight',
        asyncify(({checkFailure, getHeight}) =>
      {
        // Exit early when the forward fails as the intercepting node
        if (!checkFailure) {
          return;
        }

        // Exit early when the checked failure is the final failure
        if (!getHeight) {
          return checkFailure.failure_message;
        }

        return forwardHopFailure({
          hash: args.hash,
          height: getHeight.current_block_height,
          onion: args.onion,
          reason: args.failure_reason,
          secrets: args.failure_authentication,
        }).failure_message;
      })],

      // Fail the forward back to the sender with the failure
      reject: [
        'failureCode',
        'failureMessage',
        ({failureCode, failureMessage}, cbk) =>
      {
        // The callback is called once the rejection is written to the stream
        return args.subscription.write({
          action: forwardPaymentActions.reject,
          failure_code: failureCode,
          failure_message: failureMessage,
          incoming_circuit_key: args.incoming_circuit_key,
        },
        err => {
          if (!!err) {
            return cbk([503, 'UnexpectedErrorRejectingForward', {err}]);
          }

          return cbk();
        });
      }],
    },
    returnResult({reject, resolve}, cbk));
  });
};
