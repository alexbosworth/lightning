const {featureFlagsFromHex} = require('bolt09');

const {chainId} = require('./../bolt02');
const rpcBlindedPathAsPath = require('./rpc_blinded_path_as_path');

const asDate = n => new Date(Number(n) * msPerSec).toISOString();
const bitcoin = {chain: 'bitcoin', network: 'mainnet'};
const bufferAsHex = buffer => buffer.toString('hex');
const hashByteLength = 32;
const {isArray} = Array;
const {isBuffer} = Buffer;
const isDate = n => Number(n) <= maxDateSeconds;
const isHash = n => isBuffer(n) && n.length === hashByteLength;
const {isSafeInteger} = Number;
const lengthAsHex = n => n.length.toString(16).padStart(4, '0');
const {MAX_SAFE_INTEGER} = Number;
const maxDateSeconds = 864e10;
const msPerSec = 1e3;

/** Derive offer details from a decoded offer

  {
    [absolute_expiry]: <Expires At Epoch Time Number String>
    [amount]: <Amount Millitokens or Currency Minor Units String>
    chains: [<Chain Id Hex String>]
    [currency]: <ISO 4217 Currency Code String>
    [description]: <Description String>
    features: <Feature Bits Buffer Object>
    [issuer]: <Issuer Identifier String>
    offer_hash: <Offer Hash Buffer Object>
    offer_issuer_id: <Issuer Node Public Key Buffer Object>
    offer_paths: [{
      blinded_hops: [{
        blinded_node: <Blinded Node Public Key Buffer Object>
        encrypted_data: <Encrypted Data Buffer Object>
      }]
      blinding_point: <Path Key Buffer Object>
      introduction_node: <Node Public Key or Edge Reference Buffer Object>
    }]
    [quantity_max]: <Maximum Quantity Number String>
  }

  @throws
  <Error>

  @returns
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
module.exports = args => {
  if (!args) {
    throw new Error('ExpectedDecodedOfferToDeriveOfferDetails');
  }

  if (!!args.absolute_expiry && !isDate(args.absolute_expiry)) {
    throw new Error('ExpectedExpiryWithinDateRangeToDeriveOfferDetails');
  }

  if (!isArray(args.chains)) {
    throw new Error('ExpectedChainsArrayToDeriveOfferDetails');
  }

  if (!isBuffer(args.features)) {
    throw new Error('ExpectedFeatureBitsToDeriveOfferDetails');
  }

  if (!isHash(args.offer_hash)) {
    throw new Error('ExpectedOfferHashToDeriveOfferDetails');
  }

  if (!isBuffer(args.offer_issuer_id)) {
    throw new Error('ExpectedIssuerIdToDeriveOfferDetails');
  }

  if (!isArray(args.offer_paths)) {
    throw new Error('ExpectedOfferPathsArrayToDeriveOfferDetails');
  }

  if (!!args.quantity_max && !isSafeInteger(Number(args.quantity_max))) {
    throw new Error('ExpectedSafeMaxQuantityToDeriveOfferDetails');
  }

  // The features decoder expects a length prefix before the feature bits
  const {features} = featureFlagsFromHex({
    hex: `${lengthAsHex(args.features)}${bufferAsHex(args.features)}`,
  });

  const expiry = args.absolute_expiry;
  // A max of zero is how an offer says that there is no limit
  const max = Number(args.quantity_max) || MAX_SAFE_INTEGER;
  const paths = args.offer_paths.map(path => rpcBlindedPathAsPath(path));

  return {
    features,
    amount: !args.currency ? undefined : args.amount,
    // An offer that does not name its chains is for bitcoin
    chains: !args.chains.length ? [chainId(bitcoin).chain] : args.chains,
    currency: args.currency || undefined,
    description: args.description || undefined,
    expires_at: !expiry ? undefined : asDate(expiry),
    id: bufferAsHex(args.offer_hash),
    issuer: args.issuer || undefined,
    issuer_id: bufferAsHex(args.offer_issuer_id) || undefined,
    max_quantity: !args.quantity_max ? undefined : max,
    // The amount is in millitokens unless it is in a currency
    mtokens: !!args.currency ? undefined : args.amount,
    paths: !paths.length ? undefined : paths,
  };
};
