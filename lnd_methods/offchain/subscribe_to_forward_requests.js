const {createHash} = require('crypto');
const EventEmitter = require('events');

const {forwardPaymentActions} = require('./payment_states');
const {isLnd} = require('./../../lnd_requests');
const rejectForward = require('./reject_forward');
const writeResolution = require('./write_resolution');
const {rpcForwardAsForwardRequest} = require('./../../lnd_responses');

const bufferFromHex = hex => Buffer.from(hex, 'hex');
const endedError = [503, 'ExpectedOpenStreamToResolveForwardRequest'];
const event = 'forward_request';
const isNegative = n => BigInt(n) < BigInt(0);
const isSecret = n => !!n && /^[0-9A-F]{64}$/i.test(n);
const method = 'htlcInterceptor';
const sha256 = n => createHash('sha256').update(n).digest('hex');
const type = 'router';

/** Subscribe to requests to forward payments

  Note that the outbound channel is only the requested channel, another may be
  selected internally to complete the forward.

  Invalid requests that have invalid fees or CLTVs cannot be forwarded and are
  not emitted, they are released for LND to fail

  Rejecting with `failure_authentication` fails the forward back as a hop
  further along the route. `failure_authentication` is the onion shared
  secrets of the hops from the next hop to the hop the failure is returned
  from, so the payer authenticates the failure as coming from that hop. Each
  shared secret is the SHA256 hash of the compressed ECDH point of the hop key
  and the onion ephemeral public key, the 33 bytes after the onion version
  byte, like how `diffieHellmanComputeSecret` derives it. `decryptPaymentOnion`
  in bolt04 gives the onion for each further hop.

  `failure_reason` is the reason the forward failed:
  - Without `failure_authentication`, failing as this node:
    - `temporary_channel_failure`: The default
    - `invalid_onion_hmac`, `invalid_onion_key`, `invalid_onion_version`
  - When the hop the failure is returned from is the final hop:
    - `unknown_payment_hash`: The default
    - `mpp_timeout`, `temporary_node_failure`, `permanent_node_failure`
  - When it is not the final hop, a reason is required:
    - `temporary_node_failure`, `permanent_node_failure`

  `failure_height` is the block height reported with an
  `unknown_payment_hash` failure, and is only for that failure reason. The
  payer uses it to tell an unknown payment apart from a payment that arrived
  too close to its expiry. When it is not specified, the current block height
  of the intercepting node is used. `unknown_payment_hash` is BOLT 4
  `incorrect_or_unknown_payment_details`.

  Each shared secret is checked against its layer of the `onion`. Forwards
  into a blinded path are not supported: hops of a blinded path use blinded
  keys.

  The subscription is canceled after its last `forward_request` listener is
  removed and its held forwards are resolved. Forwards without a listener are
  resumed while the stream is open.

  Call `cancel()` to close the stream immediately, including when giving up on
  held forwards after a write error. Repeated calls have no effect. The stream
  can report the gRPC `CANCELLED` status through the `error` event.

  On disconnect, LND resumes still-held off-chain HTLCs by default. With
  `requireinterceptor` enabled, LND replays them to a reconnecting interceptor
  and fails them back if they reach their auto-fail height while still held.
  On-chain HTLCs remain subject to on-chain resolution.

  A forward is resolved once: accepting, rejecting or settling a forward that
  is already resolved, or that is still being resolved, returns an error, as
  does resolving after the stream to LND ended. When a resolution is not made
  the returned Promise is rejected with an error and the forward stays held
  to be resolved again, or is failed back if the listener threw.

  `secret` is the preimage of the payment hash of the forward.

  Requires `offchain:read`, `offchain:write` permission

  Requires `onchain:read` or `info:read` permission when rejecting with an
  `unknown_payment_hash` failure without a `failure_height`

  {
    lnd: <Authenticated LND API Object>
  }

  @throws
  <Error>

  @returns
  <EventEmitter Object with cancel: () => void>

  @event 'forward_request'
  {
    accept: () => {}
    cltv_delta: <Difference Between Out and In CLTV Height Number>
    fee: <Routing Fee Tokens Rounded Down Number>
    fee_mtokens: <Routing Fee Millitokens String>
    hash: <Payment Hash Hex String>
    in_channel: <Inbound Standard Format Channel Id String>
    in_payment: <Inbound Channel Payment Id Number>
    messages: [{
      type: <Message Type Number String>
      value: <Raw Value Hex String>
    }]
    mtokens: <Millitokens to Forward To Next Peer String>
    [onion]: <Hex Serialized Next-Hop Onion Packet To Forward String>
    [out_channel]: <Requested Outbound Channel Standard Format Id String>
    [out_public_key]: <Requested Next Hop Node Public Key Hex String>
    reject: <Reject Forward Function> ({
      [failure_authentication]: [<Hop Onion Shared Secret Hex String>]
      [failure_height]: <Unknown Payment Hash Failure Block Height Number>
      [failure_reason]: <Failure Reason String>
    }) => {}
    settle: <Short Circuit Function> ({secret: <Preimage Hex String>}) => {}
    timeout: <CLTV Timeout Height Number>
    tokens: <Tokens to Forward to Next Peer Rounded Down Number>
  }
*/
module.exports = ({lnd}) => {
  if (!isLnd({lnd, method, type})) {
    throw new Error('ExpectedAuthenticatedLndToSubscribeToForwardRequests');
  }

  const emitter = new EventEmitter();
  const held = new Set();
  const stream = {is_ended: false};
  const sub = lnd[type][method]({});

  // Forwards cannot be resolved once the stream to LND has ended
  const end = () => {
    stream.is_ended = true;
    held.clear();

    return;
  };

  ['end', 'error'].forEach(n => sub.on(n, end));

  const cancel = () => {
    // Exit early when the stream already ended or was canceled
    if (stream.is_ended) {
      return;
    }

    end();
    sub.cancel();

    return;
  };

  emitter.cancel = cancel;

  // Resolutions are only written while the stream to LND is open
  const writer = {
    write: (message, cbk = () => {}) => {
      // Exit early when the stream ended while the resolution was being made
      if (stream.is_ended) {
        return cbk(endedError);
      }

      return sub.write(message, cbk);
    },
  };

  const emitErr = err => {
    if (!emitter.listenerCount('error')) {
      return;
    }

    return emitter.emit('error', err);
  };

  // Cancel the subscription without listeners or forwards left to resolve
  const cancelWhenIdle = () => {
    // Exit early when a listener may still resolve a forward
    if (!!emitter.listenerCount(event) || !!held.size) {
      return;
    }

    return cancel();
  };

  // Cancel the subscription when all listeners are removed
  emitter.on('removeListener', () => cancelWhenIdle());

  sub.on('data', data => {
    // Exit early when data was buffered before the stream ended
    if (stream.is_ended) {
      return;
    }

    const key = data.incoming_circuit_key;

    // A forward is resolved once, LND ends the stream on a second resolution
    const resolution = {is_listener_failed: false, is_resolved: false};

    // Note the forward as resolved, unless it was already resolved
    const resolve = () => {
      if (resolution.is_resolved) {
        throw [400, 'UnexpectedResolutionOfResolvedForwardRequest'];
      }

      resolution.is_resolved = true;

      return;
    };

    // A forward no longer held may leave the subscription idle to cancel
    const release = () => {
      held.delete(resolution);

      return cancelWhenIdle();
    };

    // Hold a forward that was not resolved, or fail it back without a listener
    const unresolve = () => {
      // Exit early when the listener can still resolve the forward
      if (!resolution.is_listener_failed) {
        resolution.is_resolved = false;

        return;
      }

      writer.write({
        action: forwardPaymentActions.reject,
        incoming_circuit_key: key,
      });

      return release();
    };

    // Resolve the forward, unresolving it when the resolution is not made
    const resolveWith = async resolving => {
      if (stream.is_ended) {
        throw endedError;
      }

      resolve();

      try {
        await resolving();
      } catch (err) {
        unresolve();

        // A forward cannot be resolved again once the stream has ended
        throw stream.is_ended ? endedError : err;
      }

      return release();
    };

    // Send a resolution of the forward to LND
    const write = message => writeResolution({
      message: {...message, incoming_circuit_key: key},
      subscription: writer,
    });

    try {
      const request = rpcForwardAsForwardRequest(data);

      // Exit early and let LND fail requests that cannot possibly be forwarded
      if (isNegative(request.fee_mtokens) || isNegative(request.cltv_delta)) {
        return writer.write({
          action: forwardPaymentActions.accept,
          incoming_circuit_key: key,
        });
      }

      // Exit early and let LND forward requests without a listener to resolve
      if (!emitter.listenerCount(event)) {
        return writer.write({
          action: forwardPaymentActions.accept,
          incoming_circuit_key: key,
        });
      }

      // The subscription stays open while a listener holds the forward
      held.add(resolution);

      // A throwing listener fails the HTLC back rather than leaving it held
      return emitter.emit(event, {
        accept: async () => await resolveWith(() => {
          return write({action: forwardPaymentActions.accept});
        }),
        cltv_delta: request.cltv_delta,
        fee: request.fee,
        fee_mtokens: request.fee_mtokens,
        hash: request.hash,
        in_channel: request.in_channel,
        in_payment: request.in_payment,
        messages: request.messages,
        mtokens: request.mtokens,
        onion: request.onion,
        out_channel: request.out_channel,
        out_public_key: request.out_public_key,
        reject: async args => {
          // A chosen failure has at least one of the failure arguments
          const isChosenFailure = !!args && [
            args.failure_authentication,
            args.failure_height,
            args.failure_reason,
          ].some(n => n !== undefined);

          // Exit early when not failing back with a chosen failure
          if (!isChosenFailure) {
            return await resolveWith(() => {
              return write({action: forwardPaymentActions.reject});
            });
          }

          return await resolveWith(() => rejectForward({
            lnd,
            failure_authentication: args.failure_authentication,
            failure_height: args.failure_height,
            failure_reason: args.failure_reason,
            hash: request.hash,
            incoming_circuit_key: key,
            onion: request.onion,
            subscription: writer,
          }));
        },
        settle: async args => {
          if (!args || !isSecret(args.secret)) {
            throw [400, 'ExpectedPaymentSecretToSettleForwardRequest'];
          }

          // LND ends the stream when the preimage is not for the hash
          if (sha256(bufferFromHex(args.secret)) !== request.hash) {
            throw [400, 'ExpectedSecretForPaymentHashToSettleForwardRequest'];
          }

          return await resolveWith(() => write({
            action: forwardPaymentActions.settle,
            preimage: bufferFromHex(args.secret),
          }));
        },
        timeout: request.timeout,
        tokens: request.tokens,
      });
    } catch (err) {
      // A forward in the middle of being resolved is failed back if that fails
      resolution.is_listener_failed = true;

      // Fail back a forward that a throwing listener left held
      if (!resolution.is_resolved) {
        resolve();

        writer.write({
          action: forwardPaymentActions.reject,
          incoming_circuit_key: key,
        });

        release();
      }

      return emitErr([503, err.message]);
    }
  });

  sub.on('error', err => emitErr(err));

  return emitter;
};
