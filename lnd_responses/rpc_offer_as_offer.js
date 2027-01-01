const dateFromEpoch = epoch => new Date(Number(epoch) * 1e3).toISOString();
const hashByteLength = 32;
const isBoolean = n => n === false || n === true;
const {isBuffer} = Buffer;
const isHash = n => isBuffer(n) && n.length === hashByteLength;

/** Derive an offer from an RPC offer

  {
    creation_date: <Created At Epoch Time Number String>
    disabled: <Offer is Disabled Bool>
    index: <Offer Index Number String>
    offer: <BOLT 12 Encoded Offer String>
    offer_hash: <Offer Hash Buffer Object>
  }

  @throws
  <Error>

  @returns
  {
    created_at: <Offer Created At ISO 8601 Date String>
    id: <Offer Hash Hex String>
    index: <Offer Index Number>
    is_disabled: <Offer is Disabled Bool>
    offer: <BOLT 12 Encoded Offer String>
  }
*/
module.exports = args => {
  if (!args) {
    throw new Error('ExpectedRpcOfferToDeriveOffer');
  }

  if (!args.creation_date) {
    throw new Error('ExpectedCreationDateToDeriveOffer');
  }

  if (!isBoolean(args.disabled)) {
    throw new Error('ExpectedDisabledStatusToDeriveOffer');
  }

  if (!args.index) {
    throw new Error('ExpectedOfferIndexToDeriveOffer');
  }

  if (!args.offer) {
    throw new Error('ExpectedEncodedOfferToDeriveOffer');
  }

  if (!isHash(args.offer_hash)) {
    throw new Error('ExpectedOfferHashToDeriveOffer');
  }

  return {
    created_at: dateFromEpoch(args.creation_date),
    id: args.offer_hash.toString('hex'),
    index: Number(args.index),
    is_disabled: args.disabled,
    offer: args.offer,
  };
};
