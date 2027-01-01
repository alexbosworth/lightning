const asyncAuto = require('async/auto');
const {returnResult} = require('asyncjs-util');
const {status} = require('@grpc/grpc-js');

const {isAmount} = require('./../../bolt00');
const {isLnd} = require('./../../lnd_requests');

const {ceil} = Math;
const confidenceDenominator = 1e6;
const hexAsBuffer = hex => Buffer.from(hex, 'hex');
const isProbability = n => Number.isFinite(n) && n >= 0 && n <= 1;
const method = 'queryProbability';
const type = 'router';
const unimplementedCode = status.UNIMPLEMENTED;
const unimplementedError = 'unknown service routerrpc.Router';

/** Get the confidence in being able to send between a direct pair of nodes

  Requires `offchain:read` permission

  {
    from: <From Public Key Hex String>
    lnd: <Authenticated LND API Object>
    mtokens: <Millitokens To Send String>
    to: <To Public Key Hex String>
  }

  @returns via cbk or Promise
  {
    confidence: <Success Confidence Score Out Of One Million Number>
  }
*/
module.exports = ({from, lnd, mtokens, to}, cbk) => {
  return new Promise((resolve, reject) => {
    return asyncAuto({
      // Check arguments
      validate: cbk => {
        if (!from) {
          return cbk([400, 'ExpectedFromPublicKeyToGetRoutingConfidence']);
        }

        if (!isLnd({lnd, method, type})) {
          return cbk([400, 'ExpectedAuthenticatedLndToGetRoutingConfidence']);
        }

        if (!mtokens) {
          return cbk([400, 'ExpectedMillitokensToGetRoutingConfidence']);
        }

        if (!isAmount(mtokens)) {
          return cbk([400, 'ExpectedValidAmountToGetRoutingConfidence']);
        }

        if (!to) {
          return cbk([400, 'ExpectedToPublicKeyToGetRoutingConfidence']);
        }

        return cbk();
      },

      // Get probability of success
      getConfidence: ['validate', ({}, cbk) => {
        return lnd[type][method]({
          amt_msat: mtokens,
          from_node: hexAsBuffer(from),
          to_node: hexAsBuffer(to),
        },
        (err, res) => {
          // Exit early when LND does not implement the probability method
          if (!!err && err.code === unimplementedCode) {
            return cbk([501, 'QueryProbabilityNotImplemented']);
          }

          // Exit early when LND is not built with the router service
          if (!!err && err.details === unimplementedError) {
            return cbk([501, 'QueryProbabilityNotImplemented']);
          }

          if (!!err) {
            return cbk([503, 'UnexpectedErrorFromQueryProbability', {err}]);
          }

          if (!res) {
            return cbk([503, 'ExpectedResponseFromQueryProbability']);
          }

          if (!res.history) {
            return cbk([503, 'ExpectedHistoryFromQueryProbability']);
          }

          if (!isProbability(res.probability)) {
            return cbk([503, 'ExpectedProbabilityInQueryProbabilityResult']);
          }

          return cbk(null, {
            confidence: ceil(res.probability * confidenceDenominator),
          });
        });
      }],
    },
    returnResult({reject, resolve, of: 'getConfidence'}, cbk));
  });
};
