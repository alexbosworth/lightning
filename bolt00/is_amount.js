const isInt64 = n => /^\d+$/.test(n) && BigInt(n) <= maxInt64;
const {isNaN} = Number;
const isString = n => typeof n === 'string';
const maxInt64 = BigInt('0x7fffffffffffffff');

/** Determine if an amount, when there is one, would reach LND unchanged

  <Amount Number or Number String>

  @returns
  <Is Amount Bool>
*/
module.exports = amount => {
  // Exit early when there is no amount
  if (!amount && !isNaN(amount)) {
    return true;
  }

  // Exit early when the amount is a number, that would only lose a fraction
  if (!isString(amount)) {
    return amount >= 0;
  }

  // A string that is not an int64 would turn into another number when sent
  return isInt64(amount);
};
