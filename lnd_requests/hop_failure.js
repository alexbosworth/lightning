const {encryptFailure} = require('bolt04');

const {codes} = require('./hop_failures');
const {finalHopReasons} = require('./hop_failures');
const hopPayloadMtokens = require('./hop_payload_mtokens');
const isFinalErringHop = require('./is_final_erring_hop');

const {alloc} = Buffer;
const failureMessage = (code, data) => `${code}${data.toString('hex')}`;
const {from} = Buffer;
const heightOffset = 8;
const hexAsBuffer = hex => from(hex, 'hex');
const {isArray} = Array;
const isHash = n => !!n && /^[0-9A-F]{64}$/i.test(n);
const isHeight = n => isSafeInteger(n) && n >= 0 && n <= 0xffffffff;
const isHex = n => !!n && !(n.length % 2) && /^[0-9A-F]*$/i.test(n);
const {isSafeInteger} = Number;
const isSecret = n => !!n && /^[0-9A-F]{64}$/i.test(n);
const {keys} = Object;
const unknownPayment = 'unknown_payment_hash';
const unknownPaymentDataLength = 12;

/** Derive a failure encrypted by a hop along the route of a payment

  The failure is authenticated by the last hop of the onion shared secrets so
  that the sender of the payment will attribute the failure to that hop. The
  secrets are of the hops from the hop receiving the onion to the erring hop,
  and each is checked against its layer of the onion.

  The failure reasons are:
  - `mpp_timeout`: Not all parts of a multi-path payment arrived in time
  - `permanent_node_failure`: The erring hop is permanently unavailable
  - `temporary_node_failure`: The erring hop is temporarily unavailable
  - `unknown_payment_hash`: The payment is unknown or its details are
    incorrect, `incorrect_or_unknown_payment_details` with the amount the
    onion says the final hop is to receive and its current block height

  `mpp_timeout` and `unknown_payment_hash` are only for a final erring hop.
  The default reason for a final erring hop is `unknown_payment_hash`, and a
  reason is required for an erring hop that is not the final hop.

  `height` is required for an `unknown_payment_hash` failure, and is only for
  an `unknown_payment_hash` failure

  {
    hash: <Payment Hash Hex String>
    [height]: <Final Hop Current Block Height Number>
    onion: <First Hop Received Onion Packet Hex String>
    [reason]: <Failure Reason String>
    secrets: [<Hop Onion Shared Secret Hex String>]
  }

  @throws
  <Error>

  @returns
  {
    failure_message: <Encrypted Failure Packet Buffer Object>
    reason: <Failure Reason String>
  }
*/
module.exports = ({hash, height, onion, reason, secrets}) => {
  if (!isHash(hash)) {
    throw new Error('ExpectedPaymentHashForHopFailure');
  }

  if (!isHex(onion)) {
    throw new Error('ExpectedReceivedOnionForHopFailure');
  }

  if (reason !== undefined && !keys(codes).includes(reason)) {
    throw new Error('ExpectedKnownFailureReasonForHopFailure');
  }

  if (!isArray(secrets) || !secrets.length || !secrets.every(isSecret)) {
    throw new Error('ExpectedOnionSharedSecretsForHopFailure');
  }

  const erring = isFinalErringHop({hash, onion, secrets});

  const isFinal = erring.is_final;

  // A final erring hop fails with an unknown payment failure by default
  const failureReason = !isFinal || !!reason ? reason : unknownPayment;

  if (!failureReason) {
    throw new Error('ExpectedFailureReasonForIntermediateHopFailure');
  }

  if (!isFinal && finalHopReasons.includes(failureReason)) {
    throw new Error('ExpectedFinalErringHopWithReasonForHopFailure');
  }

  const isUnknownPayment = failureReason === unknownPayment;

  if (!isUnknownPayment && height !== undefined) {
    throw new Error('UnexpectedBlockHeightForHopFailure');
  }

  if (isUnknownPayment && !isHeight(height)) {
    throw new Error('ExpectedUnknownPaymentHeightForHopFailure');
  }

  const dataLength = isUnknownPayment ? unknownPaymentDataLength : Number();

  // An unknown payment failure has the HTLC amount and then the block height
  const data = alloc(dataLength);

  if (isUnknownPayment) {
    // The final hop reports the amount its onion payload says to receive
    const {mtokens} = hopPayloadMtokens({payload: erring.payload});

    data.writeBigUInt64BE(BigInt(mtokens));
    data.writeUInt32BE(height, heightOffset);
  }

  // The erring hop encrypts the failure and each hop before it obfuscates it
  const {encrypted} = encryptFailure({
    onion,
    message: failureMessage(codes[failureReason], data),
    payment_hash: hash,
    shared_secrets: secrets,
  });

  return {failure_message: hexAsBuffer(encrypted), reason: failureReason};
};
