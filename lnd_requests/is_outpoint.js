const isHash = n => /^[0-9A-F]{64}$/i.test(n);
const isUint32 = n => n >>> 0 === n;

/** Determine if an input is an outpoint that can be sent to LND

  {
    [transaction_id]: <Transaction Id Hex String>
    [transaction_vout]: <Transaction Output Index Number>
  }

  @returns
  <Is Outpoint Bool>
*/
module.exports = input => {
  // Exit early when there is no full id, a longer id would get cut when sent
  if (!input || !isHash(input.transaction_id)) {
    return false;
  }

  // An index that is not a uint32 would turn into another output's index
  return isUint32(input.transaction_vout);
};
