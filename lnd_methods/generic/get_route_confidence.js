const asyncAuto = require('async/auto');
const asyncMapSeries = require('async/mapSeries');
const {returnResult} = require('asyncjs-util');

const getForwardingConfidence = require('./../offchain/get_forwarding_confidence');
const getIdentity = require('./../info/get_identity');
const {isLnd} = require('./../../lnd_requests');

const defaultOdds = 950000;
const {isArray} = Array;
const method = 'queryProbability';
const notFoundIndex = -1;
const oddsDenominator = BigInt(1e6);
const two = BigInt(2);
const type = 'router';
const unimplemented = 'QueryProbabilityNotImplemented';

// Multiply the odds of every hop exactly, rounding once to a whole score
const combine = odds => {
  const denominator = odds.reduce(sum => sum * oddsDenominator, BigInt(1));
  const numerator = odds.reduce((sum, n) => sum * BigInt(n), oddsDenominator);

  return Number((numerator * two + denominator) / (denominator * two));
};

/** Get confidence of successfully routing a payment to a destination

  Requires `offchain:read` permission

  If `from` is not set, self is default

  {
    [from]: <Starting Hex Serialized Public Key>
    hops: [{
      forward_mtokens: <Forward Millitokens String>
      public_key: <Forward Edge Public Key Hex String>
    }]
    lnd: <Authenticated LND API Object>
  }

  @returns via cbk or Promise
  {
    confidence: <Confidence Score Out Of One Million Number>
  }
*/
module.exports = ({from, hops, lnd}, cbk) => {
  return new Promise((resolve, reject) => {
    return asyncAuto({
      // Check arguments
      validate: cbk => {
        if (!isArray(hops)) {
          return cbk([400, 'ExpectedArrayOfHopsToCalculateRoutingOdds']);
        }

        if (hops.findIndex(n => !n.public_key) !== notFoundIndex) {
          return cbk([400, 'ExpectedHopsWithEdges']);
        }

        if (!isLnd({lnd, method, type})) {
          return cbk([400, 'ExpectedAuthenticatedLndToGetRouteConfidence']);
        }

        return cbk();
      },

      // Source key
      source: ['validate', ({}, cbk) => {
        if (!!from) {
          return cbk(null, {public_key: from});
        }

        return getIdentity({lnd}, cbk);
      }],

      // Pairs of nodes that forward along the route
      pairs: ['source', ({source}, cbk) => {
        return cbk(null, hops.map((hop, i) => ({
          from: !i ? source.public_key : hops[i - 1].public_key,
          mtokens: hop.forward_mtokens,
          to: hop.public_key,
        })));
      }],

      // Get the odds of forwarding between each pair along the route
      odds: ['pairs', ({pairs}, cbk) => {
        return asyncMapSeries(pairs, (pair, cbk) => {
          return getForwardingConfidence({
            lnd,
            from: pair.from,
            mtokens: pair.mtokens,
            to: pair.to,
          },
          (err, res) => {
            if (!!err) {
              return cbk(err);
            }

            return cbk(null, res.confidence);
          });
        },
        (err, odds) => {
          // Exit early with default odds when LND cannot query probability
          if (!!err && err[1] === unimplemented) {
            return cbk(null, pairs.map(() => defaultOdds));
          }

          if (!!err) {
            return cbk(err);
          }

          return cbk(null, odds);
        });
      }],

      // Combine the odds of every hop into a single confidence score
      confidence: ['odds', ({odds}, cbk) => {
        return cbk(null, {confidence: combine(odds)});
      }],
    },
    returnResult({reject, resolve, of: 'confidence'}, cbk));
  });
};
