const {ceil} = Math;
const {floor} = Math;
const mtokensPerVbyteInTokenPerKw = 4;
const vbytesPerKw = 250;

/** Get a chain fee rate as whole tokens per 1000 weight units, rounded up

  {
    [mtokens_per_vbyte]: <Fee Rate Millitokens Per Virtual Byte Number>
    [tokens_per_vbyte]: <Fee Rate Tokens Per Virtual Byte Number>
  }

  @returns
  {
    [tokens_per_kw]: <Fee Rate Tokens Per 1000 Weight Units Number>
  }
*/
module.exports = args => {
  // Exit early when the rate is in millitokens
  if (!!args.mtokens_per_vbyte) {
    // One token per kw is 4 mtokens per vbyte, round up to whole tokens
    const perKw = ceil(args.mtokens_per_vbyte / mtokensPerVbyteInTokenPerKw);

    return {tokens_per_kw: perKw};
  }

  // Exit early when there is no rate
  if (!args.tokens_per_vbyte) {
    return {};
  }

  const rate = args.tokens_per_vbyte;

  const perKw = rate * vbytesPerKw;

  // Float noise can lift a rate that is whole per kw above its value
  const isWholePerKw = floor(perKw) / vbytesPerKw === rate;

  return {tokens_per_kw: isWholePerKw ? floor(perKw) : ceil(perKw)};
};
