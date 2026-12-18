import {EventEmitter} from 'events';

import {AuthenticatedLightningArgs} from '../../typescript';

export type SubscribeToForwardRequestsSubscription = EventEmitter & {
  /** Close the interceptor stream immediately, even with held forwards. */
  cancel: () => void;
};

export type SubscribeToForwardRequestsFailureReason =
  | 'invalid_onion_hmac'
  | 'invalid_onion_key'
  | 'invalid_onion_version'
  | 'mpp_timeout'
  | 'permanent_node_failure'
  | 'temporary_channel_failure'
  | 'temporary_node_failure'
  | 'unknown_payment_hash';

export type SubscribeToForwardRequestsForwardRequestEvent = {
  accept: () => Promise<void>;
  /** Difference Between Out and In CLTV Height */
  cltv_delta: number;
  /** Routing Fee Tokens Rounded Down */
  fee: number;
  /** Routing Fee Millitokens */
  fee_mtokens: string;
  /** Payment Hash Hex */
  hash: string;
  /** Inbound Standard Format Channel Id */
  in_channel: string;
  /** Inbound Channel Payment Id */
  in_payment: number;
  messages: {
    /** Message Type number */
    type: string;
    /** Raw Value Hex */
    value: string;
  }[];
  /** Millitokens to Forward To Next Peer */
  mtokens: string;
  /** Hex Serialized Next-Hop Onion Packet To Forward */
  onion?: string;
  /** Requested Outbound Channel Standard Format Id */
  out_channel?: string;
  /** Requested Next Hop Node Public Key Hex */
  out_public_key?: string;
  /** Reject Forward */
  reject: (args?: {
    /** Hop Onion Shared Secret Hex */
    failure_authentication?: string[];
    /** Unknown Payment Hash Failure Block Height */
    failure_height?: number;
    /** Failure Reason */
    failure_reason?: SubscribeToForwardRequestsFailureReason;
  }) => Promise<void>;
  /** Short Circuit */
  settle: (args: {secret: string}) => Promise<void>;
  /** CLTV Timeout Height */
  timeout: number;
  /** Tokens to Forward to Next Peer Rounded Down */
  tokens: number;
};

/**
 * Subscribe to requests to forward payments
 *
 * Note that the outbound channel is only the requested channel, another may be
selected internally to complete the forward.
 *
 * Invalid requests that have invalid fees or CLTVs cannot be forwarded and are
not emitted, they are released for LND to fail
 *
 * Rejecting with `failure_authentication` fails the forward back as a hop
further along the route. `failure_authentication` is the onion shared
secrets of the hops from the next hop to the hop the failure is returned
from, so the payer authenticates the failure as coming from that hop. Each
shared secret is the SHA256 hash of the compressed ECDH point of the hop key
and the onion ephemeral public key, the 33 bytes after the onion version
byte, like how `diffieHellmanComputeSecret` derives it. `decryptPaymentOnion`
in bolt04 gives the onion for each further hop.
 *
 * `failure_reason` is the reason the forward failed:
 * - Without `failure_authentication`, failing as this node:
 *   - `temporary_channel_failure`: The default
 *   - `invalid_onion_hmac`, `invalid_onion_key`, `invalid_onion_version`
 * - When the hop the failure is returned from is the final hop:
 *   - `unknown_payment_hash`: The default
 *   - `mpp_timeout`, `temporary_node_failure`, `permanent_node_failure`
 * - When it is not the final hop, a reason is required:
 *   - `temporary_node_failure`, `permanent_node_failure`
 *
 * `failure_height` is the block height reported with an
`unknown_payment_hash` failure, and is only for that failure reason. The
payer uses it to tell an unknown payment apart from a payment that arrived
too close to its expiry. When it is not specified, the current block height
of the intercepting node is used. `unknown_payment_hash` is BOLT 4
`incorrect_or_unknown_payment_details`.
 *
 * Each shared secret is checked against its layer of the `onion`. Forwards
into a blinded path are not supported: hops of a blinded path use blinded
keys.
 *
 * The subscription is canceled after its last `forward_request` listener is
removed and its held forwards are resolved. Forwards without a listener are
resumed while the stream is open.
 *
 * Call `cancel()` to close the stream immediately, including when giving up on
held forwards after a write error. Repeated calls have no effect. The stream
can report the gRPC `CANCELLED` status through the `error` event.
 *
 * On disconnect, LND resumes still-held off-chain HTLCs by default. With
`requireinterceptor` enabled, LND replays them to a reconnecting interceptor
and fails them back if they reach their auto-fail height while still held.
On-chain HTLCs remain subject to on-chain resolution.
 *
 * A forward is resolved once: accepting, rejecting or settling a forward that
is already resolved, or that is still being resolved, returns an error, as
does resolving after the stream to LND ended. When a resolution is not made
the returned Promise is rejected with an error and the forward stays held
to be resolved again, or is failed back if the listener threw.
 *
 * `secret` is the preimage of the payment hash of the forward.
 *
 * Requires `offchain:read`, `offchain:write` permission
 *
 * Requires `onchain:read` or `info:read` permission when rejecting with an
`unknown_payment_hash` failure without a `failure_height`
 */
export const subscribeToForwardRequests: (
  args: AuthenticatedLightningArgs,
) => SubscribeToForwardRequestsSubscription;
