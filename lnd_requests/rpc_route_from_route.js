const {isAmount} = require('./../bolt00');
const rpcHopFromHop = require('./rpc_hop_from_hop');

const isNumber = n => !isNaN(n);

/** RPC formatted route from a route

  A route into a blinded path has `encrypted_data` on the hops in the path and
  `path_key` on the introduction node hop. The final hop of a blinded path is
  given `total_mtokens` in place of a payment identifier record.

  {
    fee: <Route Fee Tokens Number>
    fee_mtokens: <Route Fee Millitokens String>
    hops: [{
      channel: <Standard Format Channel Id String>
      [encrypted_data]: <Blinded Path Encrypted Data Hex String>
      fee: <Fee Number>
      fee_mtokens: <Fee Millitokens String>
      forward: <Forward Tokens Number>
      forward_mtokens: <Forward Millitokens String>
      [messages]: [{
        type: <Message Type Number String>
        value: <Message Raw Value Hex Encoded String>
      }]
      [path_key]: <Blinded Path Key Hex String>
      [public_key]: <Forward Edge Public Key Hex String>
      timeout: <Timeout Block Height Number>
    }]
    [messages]: [{
      type: <Message Type Number String>
      value: <Message Raw Value Hex Encoded String>
    }]
    mtokens: <Total Fee-Inclusive Millitokens String>
    [payment]: <Payment Identifier Hex String>
    timeout: <Timeout Block Height Number>
    tokens: <Total Fee-Inclusive Tokens Number>
    [total_mtokens]: <Total Millitokens String>
  }

  @throws
  <Error>

  @returns
  {
    hops: [{
      amt_to_forward: <Tokens to Forward String>
      amt_to_forward_msat: <Millitokens to Forward String>
      [blinding_point]: <Blinded Path Key Buffer Object>
      chan_id: <Numeric Format Channel Id String>
      [custom_records]: {<TLV Type Number String>: <TLV Value Buffer Object>}
      [encrypted_data]: <Blinded Path Encrypted Data Buffer Object>
      expiry: <Timeout Chain Height Number>
      fee: <Fee in Tokens Number>
      fee_msat: <Fee in Millitokens Number>
      [pub_key]: <Next Hop Public Key Hex String>
      tlv_payload: <Has Extra TLV Data Bool>
      [mpp_record]: {
        payment_addr: <Payment Identifier Buffer>
        total_amt_msat: <Total Payment Millitokens Amount String>
      }
      [total_amt_msat]: <Blinded Path Total Payment Millitokens String>
    }]
    total_amt: <Total Tokens String>
    total_amt_msat: <Route Total Millitokens String>
    total_fees: <Route Fee Tokens String>
    total_fees_msat: <Route Total Fees Millitokens String>
    total_time_lock: <Route Total Timelock Number>
  }
*/
module.exports = args => {
  if (!isNumber(args.fee)) {
    throw new Error('ExpectedFeeNumberToMapRouteToRpcRoute');
  }

  if (!isNumber(args.tokens)) {
    throw new Error('ExpectedTokensNumberToMapRouteToRpcRoute');
  }

  if (!isAmount(args.mtokens)) {
    throw new Error('ExpectedValidAmountToMapRouteToRpcRoute');
  }

  if (!isAmount(args.total_mtokens)) {
    throw new Error('ExpectedValidTotalAmountToMapRouteToRpcRoute');
  }

  const hops = args.hops.map(hop => rpcHopFromHop(hop));

  const finalHopIndex = hops.length - 1;
  const payAddress = !args.payment ? null : Buffer.from(args.payment, 'hex');

  const finalHop = args.hops[finalHopIndex] || {};

  // A blinded path final hop is given the total amount in its payload
  if (!!finalHop.encrypted_data) {
    if (!!args.payment) {
      throw new Error('ExpectedNoPaymentIdentifierForBlindedPathRoute');
    }

    if (!!args.messages && !!args.messages.length) {
      throw new Error('ExpectedNoMessagesForBlindedPathRoute');
    }

    const totalMtokens = args.total_mtokens || finalHop.forward_mtokens;

    hops[finalHopIndex].total_amt_msat = totalMtokens;
  }

  // Set the payment identifier and total amount in the TLV payload
  if (!finalHop.encrypted_data && (!!args.payment || !!args.total_mtokens)) {
    hops[finalHopIndex].tlv_payload = true;

    hops[finalHopIndex].mpp_record = {
      payment_addr: payAddress || undefined,
      total_amt_msat: args.total_mtokens || undefined,
    };
  }

  // Set custom TLV payload records on the final hop
  if (!!args.messages && !!args.messages.length) {
    hops[finalHopIndex].tlv_payload = true;

    hops[finalHopIndex].custom_records = args.messages.reduce((tlv, n) => {
      tlv[n.type] = Buffer.from(n.value, 'hex');

      return tlv;
    },
    hops[finalHopIndex].custom_records || {});
  }

  return {
    hops,
    total_amt: args.tokens.toString(),
    total_amt_msat: args.mtokens,
    total_fees: args.fee.toString(),
    total_fees_msat: args.fee_mtokens,
    total_time_lock: args.timeout,
  };
};
