const {chanFormat} = require('bolt07');

const isBoolean = n => n === false || n === true;
const nsPerMs = BigInt(1e6);

/** Get RPC final HTLC event as the resolution of an incoming HTLC

  {
    final_htlc_event: {
      offchain: <HTLC Was Resolved Off Chain Bool>
      settled: <HTLC Was Settled Bool>
    }
    incoming_channel_id: <Inbound Channel Numeric Id String>
    incoming_htlc_id: <Inbound Channel Historic Index String>
    timestamp_ns: <Timestamp Nanoseconds String>
  }

  @throws
  <Error>

  @returns
  {
    at: <HTLC Resolved At ISO 8601 Date String>
    in_channel: <Inbound Standard Format Channel Id String>
    in_payment: <Inbound Channel Payment Id Number>
    is_onchain: <HTLC Was Resolved On Chain Bool>
    is_settled: <HTLC Was Settled Bool>
  }
*/
module.exports = htlc => {
  if (!htlc.final_htlc_event) {
    throw new Error('ExpectedFinalHtlcEventToDeriveResolution');
  }

  if (!isBoolean(htlc.final_htlc_event.offchain)) {
    throw new Error('ExpectedFinalHtlcOffchainStatusToDeriveResolution');
  }

  if (!isBoolean(htlc.final_htlc_event.settled)) {
    throw new Error('ExpectedFinalHtlcSettledStatusToDeriveResolution');
  }

  if (!htlc.incoming_channel_id) {
    throw new Error('ExpectedIncomingChannelIdToDeriveResolution');
  }

  if (!htlc.incoming_htlc_id) {
    throw new Error('ExpectedIncomingHtlcIdToDeriveResolution');
  }

  if (!htlc.timestamp_ns) {
    throw new Error('ExpectedHtlcTimestampToDeriveResolution');
  }

  const resolvedAt = new Date(Number(BigInt(htlc.timestamp_ns) / nsPerMs));

  const {channel} = chanFormat({number: htlc.incoming_channel_id});

  return {
    at: resolvedAt.toISOString(),
    in_channel: channel,
    in_payment: Number(htlc.incoming_htlc_id),
    is_onchain: !htlc.final_htlc_event.offchain,
    is_settled: htlc.final_htlc_event.settled,
  };
};
