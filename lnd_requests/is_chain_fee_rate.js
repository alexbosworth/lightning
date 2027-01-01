const {isAmount} = require('./../bolt00');

const minFeeRate = 1;

/** Determine if a chain fee rate, when there is one, can be sent to LND

  <Chain Fee Tokens Per Virtual Byte Number or Number String>

  @returns
  <Is Chain Fee Rate Bool>
*/
module.exports = rate => {
  // A rate below one would be sent as zero, which LND takes as no rate set
  return isAmount(rate) && !(rate > 0 && rate < minFeeRate);
};
