const asyncAuto = require('async/auto');
const asyncify = require('async/asyncify');
const {returnResult} = require('asyncjs-util');

const {isLnd} = require('./../../lnd_requests');
const {rpcOfferAsOffer} = require('./../../lnd_responses');

const defaultLimit = 100;
const errorDisabled = /BOLT 12 offers are disabled/;
const {isArray} = Array;
const isLimit = n => isSafeInteger(n) && n > 0;
const isOffset = n => isSafeInteger(n) && n >= 0;
const {isSafeInteger} = Number;
const maxLimit = 1e9;
const method = 'listOffers';
const {min} = Math;
const nextOffer = 1;
const notSupported = /unknown.*invoicesrpc.Invoices/;
const {parse} = JSON;
const {stringify} = JSON;
const type = 'invoices';

/** Get created BOLT 12 offers

  If a next token is returned, pass it to get another page of offers

  Requires `invoices:read` permission

  Requires LND started with `protocol.bolt12-offers` and `db.use-native-sql`

  This method is not supported in LND 0.21.8 and below

  {
    [limit]: <Page Result Limit Number>
    lnd: <Authenticated LND API Object>
    [token]: <Opaque Paging Token String>
  }

  @returns via cbk or Promise
  {
    [next]: <Next Opaque Paging Token String>
    offers: [{
      created_at: <Offer Created At ISO 8601 Date String>
      id: <Offer Hash Hex String>
      index: <Offer Index Number>
      is_disabled: <Offer is Disabled Bool>
      offer: <BOLT 12 Encoded Offer String>
    }]
  }
*/
module.exports = (args, cbk) => {
  return new Promise((resolve, reject) => {
    return asyncAuto({
      // Check arguments
      validate: cbk => {
        if (!!args.limit && !!args.token) {
          return cbk([400, 'UnexpectedLimitWhenPagingOffersWithToken']);
        }

        if (!!args.limit && !isLimit(args.limit)) {
          return cbk([400, 'ExpectedPositiveLimitToGetOffers']);
        }

        if (!isLnd({method, type, lnd: args.lnd})) {
          return cbk([400, 'ExpectedAuthenticatedLndToGetOffers']);
        }

        return cbk();
      },

      // Determine the paging details for the offers query
      paging: ['validate', asyncify(({}) => {
        // Exit early when there is no token to derive the paging details from
        if (!args.token) {
          return {limit: args.limit || defaultLimit};
        }

        // When there is a token, parse it out into an offset and a limit
        try {
          const {limit, offset} = parse(args.token);

          if (!isLimit(limit) || !isOffset(offset)) {
            throw new Error('ExpectedLimitAndOffsetInPagingToken');
          }

          return {limit, offset};
        } catch (err) {
          throw [400, 'ExpectedValidPagingTokenToGetOffers', {err}];
        }
      })],

      // Get the page of offers, plus one more that shows there is a next page
      listOffers: ['paging', ({paging}, cbk) => {
        return args.lnd[type][method]({
          index_offset: paging.offset,
          // A limit over a uint32 would turn into another limit when sent
          num_max_offers: min(paging.limit, maxLimit) + nextOffer,
        },
        (err, res) => {
          if (!!err && notSupported.test(err.details)) {
            return cbk([501, 'ListOffersMethodNotSupported']);
          }

          if (!!err && errorDisabled.test(err.details)) {
            return cbk([501, 'Bolt12OffersNotEnabled']);
          }

          if (!!err) {
            return cbk([503, 'UnexpectedGetOffersError', {err}]);
          }

          if (!res || !isArray(res.offers)) {
            return cbk([503, 'ExpectedArrayOfOffersInGetOffersResponse']);
          }

          return cbk(null, res.offers);
        });
      }],

      // Map the offers into the final format
      offers: ['listOffers', 'paging', asyncify(({listOffers, paging}) => {
        try {
          return listOffers.slice(0, paging.limit).map(rpcOfferAsOffer);
        } catch (err) {
          throw [503, err.message];
        }
      })],

      // Final page of offers
      page: [
        'listOffers',
        'offers',
        'paging',
        ({listOffers, offers, paging}, cbk) =>
      {
        // Exit early when there are no more offers
        if (listOffers.length === offers.length) {
          return cbk(null, {offers, next: undefined});
        }

        const [last] = offers.slice().reverse();

        return cbk(null, {
          offers,
          next: stringify({limit: paging.limit, offset: last.index}),
        });
      }],
    },
    returnResult({reject, resolve, of: 'page'}, cbk));
  });
};
