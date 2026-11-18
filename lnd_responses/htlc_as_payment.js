const {chanFormat} = require('bolt07');

const {htlcStates} = require('./constants');

const asTypeNumber = n => BigInt(`0x${n.toString('hex') || '00'}`).toString();
const dateFrom = seconds => new Date(1e3 * seconds).toISOString();
const {keys} = Object;
const mtokensPerToken = BigInt(1e3);

/** Convert raw API HTLC response to payment attributes

  {
    accept_height: <HTLC Held Since Height Number>
    accept_time: <HTLC Held Since Epoch Time Number String>
    amt_msat: <HTLC Amount Millitokens String>
    chan_id: <Numeric Channel Id String>
    custom_records: {
      <UInt64 String>: <Record Data Buffer>
    }
    expiry_height: <HTLC CLTV Expiration Height Number>
    htlc_index: <Channel HTLC Index Number String>
    mpp_total_amt_msat: <Total Payment Millitokens String>
    resolve_time: <HTLC Removed At Epoch Time Number String>
    state: <HTLC Lifecycle State String>
  }

  @throws
  <Error>

  @returns
  {
    [canceled_at]: <Payment Canceled At ISO 8601 Date String>
    [confirmed_at]: <Payment Settled At ISO 8601 Date String>
    created_at: <Payment Held Since ISO 860 Date String>
    created_height: <Payment Held Since Block Height Number>
    in_channel: <Incoming Payment Through Channel Id String>
    is_canceled: <Payment is Canceled Bool>
    is_confirmed: <Payment is Confirmed Bool>
    is_confirming: <Payment is Pending Final Settlement Bool>
    is_held: <Payment is Held Bool>
    is_secret_revealed: <HTLC State Indicates Preimage Release Bool>
    messages: [{
      type: <Message Type Number String>
      value: <Raw Value Hex String>
    }]
    mtokens: <Incoming Payment Millitokens String>
    [pending_index]: <Pending Payment Channel HTLC Index Number>
    timeout: <HTLC CLTV Timeout Height Number>
    tokens: <Payment Tokens Number>
    [total_mtokens]: <Total Millitokens String>
  }
*/
module.exports = args => {
  if (!args.accept_height) {
    throw new Error('ExpectedAcceptHeightInResponseHtlc');
  }

  if (!args.accept_time) {
    throw new Error('ExpectedAcceptTimeInResponseHtlc');
  }

  if (!args.amt_msat) {
    throw new Error('ExpectedPaymentAmountInResponseHtlc');
  }

  if (!args.chan_id) {
    throw new Error('ExpectedChannelIdInResponseHtlc');
  }

  if (!args.custom_records) {
    throw new Error('ExpectedCustomRecordsInResponseHtlc');
  }

  if (!args.expiry_height) {
    throw new Error('ExpectedHtlcExpiryHeightInResponseHtlc');
  }

  if (!args.htlc_index) {
    throw new Error('ExpectedHtlcIndexInResponseHtlc');
  }

  if (args.resolve_time === undefined) {
    throw new Error('ExpectedResolveTimeInResponseHtlc');
  }

  if (!args.state) {
    throw new Error('ExpectedHtlcStateInResponseHtlc');
  }

  const isAccepted = args.state === htlcStates.accepted;
  const isConfirming = args.state === htlcStates.confirming;
  const isFailed = args.state === htlcStates.failed;
  const isReceived = args.state === htlcStates.received;
  const isRejected = args.state === htlcStates.canceled;
  const totalMtokens = args.mpp_total_amt_msat;

  // A payment that fails after its secret is revealed ends up canceled
  const isCanceled = isFailed || isRejected;

  // A payment that is confirming is not final and is still on its channel
  const isPending = isAccepted || isConfirming;

  // A revealed secret stays revealed, whether or not the payment is collected
  const isRevealed = isConfirming || isFailed || isReceived;

  return {
    canceled_at: !isCanceled ? undefined : dateFrom(args.resolve_time),
    confirmed_at: !isReceived ? undefined : dateFrom(args.resolve_time),
    created_at: dateFrom(args.accept_time),
    created_height: args.accept_height,
    in_channel: chanFormat({number: args.chan_id}).channel,
    is_canceled: isCanceled,
    is_confirmed: isReceived,
    is_confirming: isConfirming,
    is_held: isAccepted,
    is_secret_revealed: isRevealed,
    messages: keys(args.custom_records).map(type => {
      const rawType = Buffer.from(type, 'ascii').reverse();

      return {
        type: asTypeNumber(rawType),
        value: args.custom_records[type].toString('hex'),
      };
    }),
    mtokens: args.amt_msat,
    pending_index: isPending ? Number(args.htlc_index) : undefined,
    timeout: args.expiry_height,
    tokens: Number(BigInt(args.amt_msat) / mtokensPerToken),
    total_mtokens: totalMtokens === '0' ? undefined : totalMtokens,
  };
};
