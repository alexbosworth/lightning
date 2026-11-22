const {decodeTlvStream} = require('bolt01');

const amountType = '2';
const hexAsMtokens = hex => BigInt(`0x${hex || '00'}`).toString();
const maxAmountHexLength = 16;

/** Get the millitokens that an onion hop payload says the hop is to forward

  For the final hop, this is the amount the hop is to receive

  {
    payload: <Hop Payload TLV Stream Hex String>
  }

  @throws
  <Error>

  @returns
  {
    mtokens: <Hop Payload Amount Millitokens String>
  }
*/
module.exports = ({payload}) => {
  const {records} = decodeTlvStream({encoded: payload});

  const amount = records.find(n => n.type === amountType);

  if (!amount) {
    throw new Error('ExpectedAmountRecordToGetHopPayloadMtokens');
  }

  // The amount is a u64 with its leading zero bytes left out
  if (amount.value.length > maxAmountHexLength) {
    throw new Error('ExpectedAmountInRangeToGetHopPayloadMtokens');
  }

  return {mtokens: hexAsMtokens(amount.value)};
};
