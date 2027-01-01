const isAmount = require('./is_amount');

const isUint64 = n => /^\d+$/.test(n) && BigInt(n) <= maxUint64;
const maxUint64 = BigInt('0xffffffffffffffff');

/** Determine if an amount limit, when there is one, would reach LND unchanged

  <Amount Limit Number or Number String>

  @returns
  <Is Amount Limit Bool>
*/
module.exports = limit => {
  // A limit can go higher than an amount, the largest uint64 means no limit
  return isAmount(limit) || isUint64(limit);
};
