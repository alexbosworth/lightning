const asyncAuto = require('async/auto');
const asyncify = require('async/asyncify');
const {returnResult} = require('asyncjs-util');
const {status} = require('@grpc/grpc-js');

const {isLnd} = require('./../../lnd_requests');
const {offerDetails} = require('./../../lnd_responses');

const errorChain = /offer does not support our chain/;
const errorExpired = /offer has expired/;
const invalidCode = status.INVALID_ARGUMENT;
const method = 'decodeOffer';
const notSupported = /unknown.*invoicesrpc.Invoices/;
const type = 'invoices';

/** Get decoded BOLT 12 offer details

  Requires `invoices:read` permission

  This method is not supported in LND 0.21.8 and below

  `max_quantity` is `Number.MAX_SAFE_INTEGER` when there is no limit

  {
    lnd: <Authenticated LND API Object>
    offer: <BOLT 12 Encoded Offer String>
  }

  @returns via cbk or Promise
  {
    [amount]: <Amount In Currency Minor Units String>
    chains: [<Chain Id Hex String>]
    [currency]: <ISO 4217 Currency Code String>
    [description]: <Offer Description String>
    [expires_at]: <Offer Expires At ISO 8601 Date String>
    features: [{
      bit: <BOLT 09 Feature Bit Number>
      is_required: <Feature Support is Required Bool>
      [type]: <Feature Type String>
    }]
    id: <Offer Hash Hex String>
    [issuer]: <Issuer Identifier String>
    [issuer_id]: <Issuer Node Public Key Hex String>
    [max_quantity]: <Maximum Items Per Invoice Number>
    [mtokens]: <Amount Per Item Millitokens String>
    [paths]: [{
      hops: [{
        encrypted_data: <Encrypted Recipient Data Hex String>
        relay_key: <Blinded Relaying Node Public Key Hex String>
      }]
      [introduction_edge]: <Introduction Node Edge Format Channel Id String>
      [introduction_node]: <Introduction Node Public Key Hex String>
      key: <First Hop Path Key Public Key Hex String>
    }]
  }
*/
module.exports = ({lnd, offer}, cbk) => {
  return new Promise((resolve, reject) => {
    return asyncAuto({
      // Check arguments
      validate: cbk => {
        if (!isLnd({lnd, method, type})) {
          return cbk([400, 'ExpectedAuthenticatedLndToDecodeOffer']);
        }

        if (!offer) {
          return cbk([400, 'ExpectedEncodedOfferToDecode']);
        }

        return cbk();
      },

      // Decode the offer
      decode: ['validate', ({}, cbk) => {
        return lnd[type][method]({offer}, (err, res) => {
          if (!!err && notSupported.test(err.details)) {
            return cbk([501, 'DecodeOfferMethodNotSupported']);
          }

          if (!!err && errorExpired.test(err.details)) {
            return cbk([400, 'ExpectedUnexpiredOfferToDecode']);
          }

          if (!!err && errorChain.test(err.details)) {
            return cbk([400, 'ExpectedOfferForLndChainToDecode']);
          }

          if (!!err && err.code === invalidCode) {
            return cbk([400, 'ExpectedValidOfferToDecode', {err}]);
          }

          if (!!err) {
            return cbk([503, 'UnexpectedDecodeOfferError', {err}]);
          }

          if (!res) {
            return cbk([503, 'ExpectedResponseToDecodeOfferRequest']);
          }

          return cbk(null, res);
        });
      }],

      // Map the decoded offer into the final format
      details: ['decode', asyncify(({decode}) => {
        try {
          return offerDetails(decode);
        } catch (err) {
          throw [503, err.message];
        }
      })],
    },
    returnResult({reject, resolve, of: 'details'}, cbk));
  });
};
