const {featureFlagDetails} = require('bolt09');

const htlcAsPayment = require('./htlc_as_payment');
const {htlcStates} = require('./constants');
const {invoiceStates} = require('./constants');

const {assign} = Object;
const bySettleIndex = (a, b) => Number(b.settle_index) - Number(a.settle_index);
const dateFrom = epoch => new Date(1e3 * epoch).toISOString();
const emptyHash = Buffer.alloc(32).toString('hex');
const {isArray} = Array;
const isSettledSet = n => !!Number(n.settle_index);
const {keys} = Object;
const msPerSec = 1e3;
const mtokensPerToken = BigInt(1e3);
const sum = arr => arr.reduce((sum, n) => sum + BigInt(n), BigInt(Number()));
const {values} = Object;

/** RPC Invoice as Invoice

  {
    add_index: <Invoice Added Index String>
    [amp_invoice_state]: {
      <Set Id Hex String>: {
        amt_paid_msat: <Set Amount Received Millitokens String>
        settle_index: <Set Settled Index String>
        settle_time: <Set Confirmation Date Epoch Seconds String>
        state: <Set HTLCs State String>
      }
    }
    amt_paid_msat: <LND Aggregate Paid Millitokens String>
    amt_paid_sat: <LND Aggregate Paid Tokens String>
    [bolt12_detail]: <BOLT 12 Invoice Details Object>
    cltv_expiry: <CLTV Expiration Delta String>
    creation_date: <Creation Date Epoch Seconds String>
    description_hash: <Description Hash Buffer Object>
    expiry: <Payment Expiration Seconds String>
    fallback_addr: <On-Chain Fallback Address String>
    features: {
      <Feature Number>: {
        is_known: <Feature Is Known Bool>
        is_required: <Feature Is Required Bool>
        name: <Feature Name String>
      }
    }
    htlcs: [{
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
    }]
    is_amp: <Invoice Was AMP Bool>
    is_keysend: <Invoice Was Push Payment Bool>
    memo: <Memo String>
    payment_addr: <Payment Identifying Secret Buffer Object>
    payment_request: <BOLT 11 Payment Request String>
    [preimage_released]: <LND Committed to Releasing Invoice Preimage Bool>
    private: <Invoice Includes Routing Hints Bool>
    r_hash: <Preimage Hash Buffer Object>
    r_preimage: <Preimage Buffer Object>
    route_hints: [{
      hop_hints: [{
        chan_id: <Numeric Channel Id String>
        cltv_expiry_delta: <CLTV Delta Number>
        fee_base_msat: <Base Fee Number>
        fee_proportional_millionths: <Fee Parts Millitokens Per Million Number>
        node_id: <Node Public Key Hex String>
      }]
    }]
    settle_date: <Confirmation Date Epoch Seconds String>
    settle_index: <Invoice Settled Index String>
    settled: <Invoice Is Confirmed Bool>
    state: <Invoice Status String>
    value: <Tokens Value String>
    value_msat: <Milliltokens Value String>
  }

  @throws
  <Error>

  @returns
  {
    [chain_address]: <Fallback Chain Address String>
    cltv_delta: <CLTV Delta Number>
    [confirmed_at]: <Settled at ISO 8601 Date String>
    [confirmed_index]: <Confirmed Index Number>
    confirming: <Confirming Tokens Number>
    confirming_mtokens: <Confirming Millitokens String>
    created_at: <ISO 8601 Date String>
    description: <Description String>
    [description_hash]: <Description Hash Hex String>
    expires_at: <ISO 8601 Date String>
    features: [{
      bit: <BOLT 09 Feature Bit Number>
      is_known: <Feature is Known Bool>
      is_required: <Feature Support is Required To Pay Bool>
      type: <Feature Type String>
    }]
    held: <Held Tokens Number>
    held_mtokens: <Held Millitokens String>
    id: <Payment Hash Hex String>
    index: <Index Number>
    [is_canceled]: <Invoice is Canceled Bool>
    is_confirmed: <Invoice is Confirmed Bool>
    [is_confirming]: <Invoice is Pending Final Settlement Bool>
    [is_held]: <HTLC is Held Bool>
    is_private: <Invoice is Private Bool>
    [is_push]: <Invoice is Push Payment Bool>
    [is_secret_revealed]: <LND Committed to Releasing Invoice Preimage Bool>
    mtokens: <Millitokens String>
    [payment]: <Payment Identifying Secret Hex String>
    payments: [{
      [canceled_at]: <Payment Canceled At ISO 8601 Date String>
      [confirmed_at]: <Payment Settled At ISO 8601 Date String>
      created_at: <Payment Held Since ISO 860 Date String>
      created_height: <Payment Held Since Block Height Number>
      in_channel: <Incoming Payment Through Channel Id String>
      is_canceled: <Payment is Canceled Bool>
      is_confirmed: <Payment is Confirmed Bool>
      is_confirming: <Payment is Pending Final Settlement Bool>
      is_held: <Payment is Held Bool>
      is_secret_revealed: <Secret Preimage is Revealed Bool>
      messages: [{
        type: <Message Type Number String>
        value: <Raw Value Hex String>
      }]
      mtokens: <Incoming Payment Millitokens String>
      [pending_index]: <Pending Payment Channel HTLC Index Number>
      timeout: <HTLC CLTV Timeout Height Number>
      tokens: <Payment Tokens Number>
      [total_mtokens]: <Total Millitokens String>
    }]
    received: <Received Tokens Number>
    received_mtokens: <Received Millitokens String>
    [request]: <Bolt 11 Invoice String>
    secret: <Secret Preimage Hex String>
    tokens: <Tokens Number>
  }
*/
module.exports = args => {
  if (!args) {
    throw new Error('ExpectedResponseWhenLookingUpInvoice');
  }

  if (!args.creation_date) {
    throw new Error('ExpectedInvoiceCreationDateInResponse');
  }

  if (!Buffer.isBuffer(args.description_hash)) {
    throw new Error('ExpectedDescriptionHashInGetInvoiceResposne');
  }

  if (!args.expiry) {
    throw new Error('ExpectedExpirySecondsInGetInvoiceResponse');
  }

  if (!args.features) {
    throw new Error('ExpectedFeaturesInLookupInvoiceResponse');
  }

  if (!isArray(args.htlcs)) {
    throw new Error('ExpectedArrayOfResponseHtlcs');
  }

  const isReleased = !!args.preimage_released;

  const htlcs = args.htlcs.filter(n => !!n.accept_height).map(htlc => {
    // Exit early when the HTLC is not shown as accepted after a reveal
    if (!isReleased || htlc.state !== htlcStates.accepted) {
      return htlc;
    }

    // LND shows a confirming HTLC as accepted by default after a reveal
    return assign({}, htlc, {state: htlcStates.confirming});
  });

  // Once the invoice secret is released it is revealed for every payment
  const payments = htlcs.map(htlcAsPayment).map(payment => assign(payment, {
    is_secret_revealed: isReleased || payment.is_secret_revealed,
  }));

  if (args.memo === undefined) {
    throw new Error('ExpectedMemoInLookupInvoiceResponse');
  }

  // BOLT 12 invoices have no BOLT 11 payment request
  const isBolt12 = !!args.bolt12_detail;

  if (!args.is_amp && !args.is_keysend && !isBolt12 && !args.payment_request) {
    throw new Error('ExpectedPaymentRequestForInvoice');
  }

  if (!Buffer.isBuffer(args.payment_addr)) {
    throw new Error('ExpectedPaymentAddressBufferInRpcInvoiceMessage');
  }

  if (!Buffer.isBuffer(args.r_hash)) {
    throw new Error('ExpectedPreimageHashInLookupInvoiceResponse');
  }

  if (!Buffer.isBuffer(args.r_preimage)) {
    throw new Error('ExpectedPreimageInLookupInvoiceResponse');
  }

  if (args.value === undefined) {
    throw new Error('ExpectedTokensValueInLookupInvoiceResponse');
  }

  // AMP invoices settle by HTLC set, the newest settled set is the settlement
  const sets = values(args.amp_invoice_state || {}).filter(isSettledSet);

  const ampSettled = sets.sort(bySettleIndex)[0] || {};

  const confirmedIndex = Number(args.settle_index) || ampSettled.settle_index;
  const createdAtEpochTime = Number(args.creation_date);
  const descHash = args.description_hash;
  const expiresInMs = Number(args.expiry) * msPerSec;
  const hasSettleDate = !!Number(args.settle_date);
  const isAccepted = args.state === invoiceStates.accepted;
  const isAmpPush = !args.payment_request && !!args.is_amp;
  const isConfirmed = args.state === invoiceStates.received;
  const isPendingSettle = args.state === invoiceStates.confirming;
  const mtok = (BigInt(args.value) * mtokensPerToken).toString();
  const payment = args.payment_addr.toString('hex');

  const createdAtMs = createdAtEpochTime * msPerSec;
  const hasPaymentId = !!payment && payment !== emptyHash;
  const isHeld = isAccepted && !isReleased;
  const settleDate = hasSettleDate ? args.settle_date : ampSettled.settle_time;

  // LND shows a confirming invoice as accepted by default after a reveal
  const isConfirming = isPendingSettle || (isAccepted && isReleased);

  const confirmedAt = !!settleDate ? dateFrom(settleDate) : undefined;

  const confirmedPayments = payments.filter(n => n.is_confirmed);
  const confirmingPayments = payments.filter(n => n.is_confirming);
  const heldPayments = isHeld ? payments.filter(n => n.is_held) : [];

  const confirmingMtokens = sum(confirmingPayments.map(n => n.mtokens));
  const heldMtokens = sum(heldPayments.map(n => n.mtokens));
  const settled = sum(confirmedPayments.map(n => n.mtokens));
  const settledTokens = Number(settled / mtokensPerToken);

  // Older settled invoices can have a paid amount without HTLC records
  const isLegacySettlement = isConfirmed && !args.htlcs.length;
  const usePaidAmount = !!args.is_amp || isLegacySettlement;

  return {
    payments,
    chain_address: args.fallback_addr || undefined,
    cltv_delta: Number(args.cltv_expiry),
    confirmed_at: isConfirmed ? confirmedAt : undefined,
    confirmed_index: Number(confirmedIndex) || undefined,
    confirming: Number(confirmingMtokens / mtokensPerToken),
    confirming_mtokens: confirmingMtokens.toString(),
    created_at: new Date(createdAtMs).toISOString(),
    description: args.memo,
    description_hash: !descHash.length ? undefined : descHash.toString('hex'),
    expires_at: new Date(createdAtMs + expiresInMs).toISOString(),
    features: keys(args.features).map(bit => ({
      bit: Number(bit),
      is_known: args.features[bit].is_known,
      is_required: args.features[bit].is_required,
      type: featureFlagDetails({bit: Number(bit)}).type,
    })),
    held: Number(heldMtokens / mtokensPerToken),
    held_mtokens: heldMtokens.toString(),
    id: args.r_hash.toString('hex'),
    index: Number(args.add_index),
    is_canceled: args.state === invoiceStates.canceled || undefined,
    is_confirmed: isConfirmed,
    is_confirming: isConfirming || undefined,
    is_held: isHeld || undefined,
    is_private: args.private,
    is_push: isAmpPush || args.is_keysend || undefined,
    is_secret_revealed: args.preimage_released || undefined,
    mtokens: args.value_msat === '0' ? mtok : args.value_msat,
    payment: hasPaymentId ? payment : undefined,
    received: usePaidAmount ? Number(args.amt_paid_sat) : settledTokens,
    received_mtokens: usePaidAmount ? args.amt_paid_msat : settled.toString(),
    request: args.payment_request || undefined,
    secret: args.r_preimage.toString('hex'),
    tokens: Number(args.value),
  };
};
