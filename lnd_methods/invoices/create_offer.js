const asyncAuto = require('async/auto');
const asyncify = require('async/asyncify');
const {returnResult} = require('asyncjs-util');

const {isLnd} = require('./../../lnd_requests');
const {mtokensAmount} = require('./../../bolt00');

const asEpoch = n => !n ? undefined : floor(parse(n) / msPerSec);
const errorDisabled = /BOLT 12 offers are disabled/;
const errorExists = /offer already exists/;
const errorExpiry = /absolute expiry is not in the future/;
const errorPaths = /invalid offer path config/;
const {floor} = Math;
const hashByteLength = 32;
const hexAsBuffer = hex => Buffer.from(hex, 'hex');
const {isArray} = Array;
const {isBuffer} = Buffer;
const isFuture = date => parse(date) > now();
const isHash = n => isBuffer(n) && n.length === hashByteLength;
const isMaxQuantity = n => n === undefined || (isSafeInteger(n) && n > 0);
const isMtokens = n => isNumeric(n) && BigInt(n) <= maxMtokens;
const isNumeric = n => typeof n === 'string' && /^\d+$/.test(n);
const isPathCount = n => isSafeInteger(n) && n >= 0 && n <= maxPathCount;
const isPublicKey = n => !!n && /^0[23][0-9A-F]{64}$/i.test(n);
const isPublicKeys = n => isArray(n) && n.every(key => isPublicKey(key));
const {isSafeInteger} = Number;
const maxMtokens = BigInt('0xffffffffffffffff');
const maxPathCount = 0xffffffff;
const method = 'createOffer';
const msPerSec = 1e3;
const notSupported = /unknown.*invoicesrpc.Invoices/;
const {now} = Date;
const {parse} = Date;
const singleItem = 1;
const type = 'invoices';

/** Create a BOLT 12 offer

  Requires `invoices:write` permission

  Requires LND started with `protocol.bolt12-offers` and `db.use-native-sql`

  This method is not supported in LND 0.21.8 and below

  `blinded_path` options cannot be used with `is_public_key_revealed`

  `description` is required when there is an amount

  `max_quantity` is 1 when it is not set

  {
    [blinded_path_avoid]: [<Avoid Public Key Hex String>]
    [blinded_path_hops]: <Hops Per Path With Dummy Hops Number>
    [blinded_path_min_real_hops]: <Minimum Real Hops Per Path Number>
    [blinded_paths_max]: <Maximum Blinded Paths Number>
    [description]: <Offer Description String>
    [expires_at]: <Offer Expires At ISO 8601 Date String>
    [is_public_key_revealed]: <Name Node Instead Of Blinded Paths Bool>
    lnd: <Authenticated LND API Object>
    [max_quantity]: <Maximum Items Per Invoice Number>
    [mtokens]: <Amount Per Item Millitokens String>
    [tokens]: <Amount Per Item Tokens Number>
  }

  @returns via cbk or Promise
  {
    id: <Offer Hash Hex String>
    offer: <BOLT 12 Encoded Offer String>
  }
*/
module.exports = (args, cbk) => {
  return new Promise((resolve, reject) => {
    return asyncAuto({
      // Check arguments
      validate: cbk => {
        const avoid = args.blinded_path_avoid;

        const counts = [
          args.blinded_path_hops,
          args.blinded_path_min_real_hops,
          args.blinded_paths_max,
        ];

        const pathCounts = counts.filter(n => n !== undefined);

        const hasPathOptions = avoid !== undefined || !!pathCounts.length;

        if (avoid !== undefined && !isPublicKeys(avoid)) {
          return cbk([400, 'ExpectedPublicKeysToAvoidToCreateOffer']);
        }

        // A count that is not a uint32 would turn into another count when sent
        if (!pathCounts.every(n => isPathCount(n))) {
          return cbk([400, 'ExpectedValidBlindedPathOptionsToCreateOffer']);
        }

        // LND reads a zero expiry as no expiry, so past dates stop here
        if (!!args.expires_at && !isFuture(args.expires_at)) {
          return cbk([400, 'ExpectedFutureOfferExpiry']);
        }

        if (!!args.is_public_key_revealed && hasPathOptions) {
          return cbk([400, 'UnexpectedBlindedPathOptionsForPublicKeyOffer']);
        }

        if (!isLnd({method, type, lnd: args.lnd})) {
          return cbk([400, 'ExpectedAuthenticatedLndToCreateOffer']);
        }

        if (!isMaxQuantity(args.max_quantity)) {
          return cbk([400, 'ExpectedPositiveMaxQuantityToCreateOffer']);
        }

        // An offer has no amount only when the amount is left out or is zero
        if (args.mtokens !== undefined && !isMtokens(args.mtokens)) {
          return cbk([400, 'ExpectedValidAmountToCreateOffer']);
        }

        if (args.tokens === '') {
          return cbk([400, 'ExpectedValidAmountToCreateOffer']);
        }

        return cbk();
      },

      // Determine the amount per item
      mtokens: ['validate', asyncify(({}) => {
        try {
          const {mtokens} = mtokensAmount({
            mtokens: args.mtokens,
            tokens: args.tokens,
          });

          return mtokens;
        } catch (err) {
          throw [400, err.message];
        }
      })],

      // Check the amount per item
      checkAmount: ['mtokens', ({mtokens}, cbk) => {
        // Exit early when the payer chooses the amount
        if (mtokens === undefined) {
          return cbk();
        }

        // An amount over a uint64 would turn into another amount when sent
        if (!isMtokens(mtokens)) {
          return cbk([400, 'ExpectedValidAmountToCreateOffer']);
        }

        if (!!BigInt(mtokens) && !args.description) {
          return cbk([400, 'ExpectedDescriptionToCreateOfferWithAmount']);
        }

        return cbk();
      }],

      // Create the offer
      createOffer: ['checkAmount', 'mtokens', ({mtokens}, cbk) => {
        const isMultiple = args.max_quantity > singleItem;

        // LND refuses path options for an offer that names the node
        const paths = !!args.is_public_key_revealed ? undefined : {
          max_num_paths: args.blinded_paths_max,
          min_num_real_hops: args.blinded_path_min_real_hops,
          node_omission_list: (args.blinded_path_avoid || []).map(hexAsBuffer),
          num_hops: args.blinded_path_hops,
        };

        return args.lnd[type][method]({
          absolute_expiry: asEpoch(args.expires_at),
          amount_msat: mtokens,
          blinded_path_config: paths,
          description: args.description,
          public_node_id: !!args.is_public_key_revealed,
          // Setting any max, even 1, makes payers have to state a quantity
          quantity_max: !isMultiple ? undefined : args.max_quantity,
        },
        (err, res) => {
          if (!!err && notSupported.test(err.details)) {
            return cbk([501, 'CreateOfferMethodNotSupported']);
          }

          if (!!err && errorDisabled.test(err.details)) {
            return cbk([501, 'Bolt12OffersNotEnabled']);
          }

          if (!!err && errorExpiry.test(err.details)) {
            return cbk([400, 'ExpectedFutureOfferExpiry']);
          }

          if (!!err && errorPaths.test(err.details)) {
            return cbk([
              400,
              'ExpectedValidBlindedPathOptionsToCreateOffer',
              {err},
            ]);
          }

          if (!!err && errorExists.test(err.details)) {
            return cbk([409, 'OfferAlreadyExists']);
          }

          if (!!err) {
            return cbk([503, 'UnexpectedCreateOfferError', {err}]);
          }

          if (!res) {
            return cbk([503, 'ExpectedResponseToCreateOfferRequest']);
          }

          if (!res.offer) {
            return cbk([503, 'ExpectedEncodedOfferInCreateOfferResponse']);
          }

          if (!isHash(res.offer_hash)) {
            return cbk([503, 'ExpectedOfferHashInCreateOfferResponse']);
          }

          return cbk(null, res);
        });
      }],

      // Final offer
      offer: ['createOffer', ({createOffer}, cbk) => {
        return cbk(null, {
          id: createOffer.offer_hash.toString('hex'),
          offer: createOffer.offer,
        });
      }],
    },
    returnResult({reject, resolve, of: 'offer'}, cbk));
  });
};
