const asyncAuto = require('async/auto');
const {returnResult} = require('asyncjs-util');

const {isLnd} = require('./../../lnd_requests');

const errorDisabled = /BOLT 12 offers are disabled/;
const errorNotFound = /offer not found/;
const hexAsBuffer = hex => Buffer.from(hex, 'hex');
const isHash = n => !!n && /^[0-9A-F]{64}$/i.test(n);
const method = 'enableOffer';
const notSupported = /unknown.*invoicesrpc.Invoices/;
const type = 'invoices';

/** Enable a disabled BOLT 12 offer

  Requires `invoices:write` permission

  Requires LND started with `protocol.bolt12-offers` and `db.use-native-sql`

  This method is not supported in LND 0.21.8 and below

  {
    id: <Offer Hash Hex String>
    lnd: <Authenticated LND API Object>
  }

  @returns via cbk or Promise
*/
module.exports = ({id, lnd}, cbk) => {
  return new Promise((resolve, reject) => {
    return asyncAuto({
      // Check arguments
      validate: cbk => {
        if (!isHash(id)) {
          return cbk([400, 'ExpectedOfferIdToEnableOffer']);
        }

        if (!isLnd({lnd, method, type})) {
          return cbk([400, 'ExpectedAuthenticatedLndToEnableOffer']);
        }

        return cbk();
      },

      // Enable the offer
      enable: ['validate', ({}, cbk) => {
        return lnd[type][method]({offer_hash: hexAsBuffer(id)}, err => {
          if (!!err && notSupported.test(err.details)) {
            return cbk([501, 'EnableOfferMethodNotSupported']);
          }

          if (!!err && errorDisabled.test(err.details)) {
            return cbk([501, 'Bolt12OffersNotEnabled']);
          }

          if (!!err && errorNotFound.test(err.details)) {
            return cbk([404, 'OfferToEnableNotFound']);
          }

          if (!!err) {
            return cbk([503, 'UnexpectedEnableOfferError', {err}]);
          }

          return cbk();
        });
      }],
    },
    returnResult({reject, resolve}, cbk));
  });
};
