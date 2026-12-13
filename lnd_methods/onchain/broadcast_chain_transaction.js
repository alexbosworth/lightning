const asyncAuto = require('async/auto');
const asyncify = require('async/asyncify');
const {componentsOfTransaction} = require('@alexbosworth/blockchain');
const {idForTransaction} = require('@alexbosworth/blockchain');
const {returnResult} = require('asyncjs-util');

const {isLnd} = require('./../../lnd_requests');

const acceptedMessages = ['broadcast-unverified', 'success'];
const bufFromHex = hex => Buffer.from(hex, 'hex');
const hasDuplicates = arr => new Set(arr).size !== arr.length;
const {isArray} = Array;
const isFeeRate = n => isSafeInteger(n) && n > 0;
const {isSafeInteger} = Number;
const maxParents = 24;
const method = 'publishTransaction';
const minRelayFeeError = /^unmatched backend error: -26: mempool min fee not met, (\d*) < (\d*)$/;
const neutrinoFeeRateErr = 'max fee rate is not supported for neutrino ' +
  'package broadcast';
const noFeeRateLimit = 0;
const packageMethod = 'submitPackage';
const spentIds = transaction => componentsOfTransaction({transaction})
  .inputs.map(({id}) => id);
const type = 'wallet';
const unimplementedErr = 'unimplemented';
const unknownMethodErr = /unknown method SubmitPackage/;

/** Publish a raw blockchain transaction to Blockchain network peers

  Requires LND built with `walletrpc` tag

  Requires `onchain:write` permission

  `parent_transactions` are unconfirmed transactions that `transaction`
  spends, published together with it so a parent can be accepted through
  its child's fee. This requires a bitcoind backend running Bitcoin Core
  28.0 or above: a neutrino backend publishes each transaction without a
  mempool check, and btcd does not support it

  `description` is not supported with `parent_transactions`

  `parent_transactions`, `max_tokens_per_vbyte` and
  `is_without_fee_rate_limit` are not supported in LND 0.21.1 and below

  {
    [description]: <Transaction Label String>
    [is_without_fee_rate_limit]: <Allow Any Fee Rate Bool>
    lnd: <Authenticated LND API Object>
    [max_tokens_per_vbyte]: <Fee Rate Ceiling Tokens Per VByte Number>
    [parent_transactions]: [<Unconfirmed Parent Raw Transaction Hex String>]
    transaction: <Transaction Hex String>
  }

  @returns via cbk or Promise
  {
    id: <Transaction Id Hex String>
    [replaced_transaction_ids]: [<Replaced Transaction Id Hex String>]
  }
*/
module.exports = (args, cbk) => {
  return new Promise((resolve, reject) => {
    const {lnd} = args;
    const parents = args.parent_transactions;

    const hasParents = parents !== undefined;
    const isFeeRateLimited = args.max_tokens_per_vbyte !== undefined;

    return asyncAuto({
      // Check arguments
      validate: cbk => {
        if (!isLnd({lnd, method, type})) {
          return cbk([400, 'ExpectedWalletRpcLndToSendRawTransaction']);
        }

        if (parents !== undefined && !isArray(parents)) {
          return cbk([400, 'ExpectedArrayOfParentTransactionsToBroadcast']);
        }

        if (hasParents && !parents.length) {
          return cbk([400, 'ExpectedParentTransactionsToBroadcast']);
        }

        // bitcoind accepts at most 25 transactions in a package
        if (hasParents && parents.length > maxParents) {
          return cbk([400, 'ExpectedAtMost24ParentTransactionsToBroadcast']);
        }

        // A package is not in the wallet right away so it cannot be labeled
        if (hasParents && !!args.description) {
          return cbk([400, 'UnexpectedDescriptionForPackageBroadcast']);
        }

        if (hasParents && !isLnd({lnd, type, method: packageMethod})) {
          return cbk([400, 'ExpectedWalletRpcLndToBroadcastPackage']);
        }

        if (isFeeRateLimited && !isFeeRate(args.max_tokens_per_vbyte)) {
          return cbk([400, 'ExpectedWholePositiveMaxTokensPerVbyte']);
        }

        if (isFeeRateLimited && !!args.is_without_fee_rate_limit) {
          return cbk([400, 'UnexpectedMaxTokensPerVbyteWithoutFeeRateLimit']);
        }

        const isUnlimited = !!args.is_without_fee_rate_limit;
        const isLimitSet = isFeeRateLimited || isUnlimited;

        // A fee rate ceiling only applies when broadcasting with parents
        if (isLimitSet && !hasParents) {
          return cbk([400, 'ExpectedParentTransactionsForFeeRateLimit']);
        }

        return cbk();
      },

      // Derive the id of the transaction to broadcast
      transactionId: ['validate', asyncify(({}) => {
        try {
          return idForTransaction({transaction: args.transaction}).id;
        } catch (err) {
          throw [400, 'ExpectedTransactionHexStringToBroadcastToPeers'];
        }
      })],

      // Check the parent transactions to broadcast with the transaction
      parents: ['transactionId', asyncify(({}) => {
        // Exit early when there are no parents to broadcast
        if (!hasParents) {
          return [];
        }

        const ids = (() => {
          try {
            return parents.map(n => idForTransaction({transaction: n}).id);
          } catch (err) {
            throw [400, 'ExpectedParentTransactionHexStringsToBroadcast'];
          }
        })();

        if (hasDuplicates(ids)) {
          throw [400, 'UnexpectedDuplicateParentTransaction'];
        }

        const {inputs} = componentsOfTransaction({
          transaction: args.transaction,
        });

        const spent = inputs.map(({id}) => id);

        // A package is a child with parents, each parent spent by the child
        if (ids.some(id => !spent.includes(id))) {
          throw [400, 'ExpectedParentTransactionsSpentByTransaction'];
        }

        const outputsCount = parents.map(transaction => {
          return componentsOfTransaction({transaction}).outputs.length;
        });

        // Spends of a parent are expected to spend outputs that exist
        const isMissingOutput = inputs.some(({id, vout}) => {
          return ids.includes(id) && vout >= outputsCount[ids.indexOf(id)];
        });

        if (isMissingOutput) {
          throw [400, 'ExpectedTransactionToSpendExistingParentOutputs'];
        }

        // Parents in a package cannot depend on each other
        if (parents.some(n => spentIds(n).some(id => ids.includes(id)))) {
          throw [400, 'UnexpectedParentTransactionSpendingParent'];
        }

        return parents.map(bufFromHex);
      })],

      // Publish transaction
      broadcast: ['transactionId', ({transactionId}, cbk) => {
        // Exit early when the transaction is broadcast with its parents
        if (!!hasParents) {
          return cbk();
        }

        return lnd[type][method]({
          label: args.description || undefined,
          tx_hex: bufFromHex(args.transaction),
        },
        (err, res) => {
          if (!!err && minRelayFeeError.test(err.details)) {
            const [, got, expected] = err.details.match(minRelayFeeError);

            return cbk([
              503,
              'ChainBackendMinimumRelayFeeNotMet',
              {
                fee: Number(got),
                minimum: Number(expected),
              }
            ]);
          }

          if (!!err) {
            return cbk([503, 'UnexpectedErrBroadcastingRawTx', {err}]);
          }

          if (!res) {
            return cbk([503, 'ExpectedResultOfBroadcastRawTransaction']);
          }

          if (!!res.publish_error) {
            return cbk([503, 'FailedToBroadcastRawTransaction', {res}]);
          }

          return cbk(null, {id: transactionId});
        });
      }],

      // Publish the transaction together with its parents as a package
      submit: ['parents', 'transactionId', ({parents}, cbk) => {
        // Exit early when there are no parents to publish with
        if (!hasParents) {
          return cbk();
        }

        const isUnlimited = !!args.is_without_fee_rate_limit;
        const maxRate = args.max_tokens_per_vbyte;

        // Zero means no ceiling, leaving it out uses the node default
        const limit = isUnlimited ? noFeeRateLimit : undefined;

        return lnd[type][packageMethod]({
          raw_txs: parents.concat(bufFromHex(args.transaction)),
          sat_per_vbyte: isFeeRateLimited ? maxRate : limit,
        },
        (err, res) => {
          if (!!err && unknownMethodErr.test(err.details)) {
            return cbk([501, 'BackingLndDoesNotSupportPackageBroadcast']);
          }

          if (!!err && err.details === unimplementedErr) {
            return cbk([501, 'ChainBackendDoesNotSupportPackageBroadcast']);
          }

          if (!!err && err.details === neutrinoFeeRateErr) {
            return cbk([501, 'ChainBackendDoesNotSupportPackageFeeRateLimit']);
          }

          if (!!err) {
            return cbk([503, 'UnexpectedErrBroadcastingPackage', {err}]);
          }

          if (!res) {
            return cbk([503, 'ExpectedResultOfBroadcastPackage']);
          }

          if (!res.tx_results || !isArray(res.replaced_transactions)) {
            return cbk([503, 'ExpectedTransactionResultsOfBroadcastPackage']);
          }

          return cbk(null, res);
        });
      }],

      // Check that the whole package was accepted
      packaged: ['submit', ({submit}, cbk) => {
        // Exit early when no package was published
        if (!submit) {
          return cbk();
        }

        // Neutrino cannot check acceptance, like a regular broadcast there
        if (acceptedMessages.includes(submit.package_msg)) {
          return cbk(null, {
            replaced_transaction_ids: submit.replaced_transactions,
          });
        }

        const results = Object.values(submit.tx_results);

        const rejected = results
          .filter(n => !!n.error)
          .map(n => ({id: n.txid, reason: n.error}));

        const failure = {rejected, message: submit.package_msg};

        // Exit early when nothing in the package was accepted
        if (results.length === rejected.length) {
          return cbk([503, 'FailedToBroadcastRawTransaction', failure]);
        }

        // The parents can be accepted without the transaction
        return cbk([503, 'PackageBroadcastNotFullyAccepted', failure]);
      }],

      // Final broadcast result
      published: [
        'broadcast',
        'packaged',
        'transactionId',
        ({broadcast, packaged, transactionId}, cbk) =>
      {
        // Exit early when the transaction was published without parents
        if (!packaged) {
          return cbk(null, broadcast);
        }

        return cbk(null, {
          id: transactionId,
          replaced_transaction_ids: packaged.replaced_transaction_ids,
        });
      }],
    },
    returnResult({reject, resolve, of: 'published'}, cbk));
  });
};
