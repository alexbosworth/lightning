const EventEmitter = require('events');

const asyncAuto = require('async/auto');
const asyncMapSeries = require('async/mapSeries');
const asyncWhilst = require('async/whilst');

const {emitSubscriptionEvent} = require('./../../grpc');
const {getRouteToDestination} = require('./../info');
const {getIdentity} = require('./../info');
const {isAmount} = require('./../../bolt00');
const isBlindedPath = require('./is_blinded_path');
const {isLnd} = require('./../../lnd_requests');
const {mtokensAmount} = require('./../../bolt00');
const routeIntoBlindedPath = require('./route_into_blinded_path');
const subscribeToPayViaRoutes = require('./subscribe_to_pay_via_routes');
const targetPastSelf = require('./target_past_self');
const targetsForBlindedPaths = require('./targets_for_blinded_paths');

const defaultPathTimeoutMs = 1000 * 60;
const defaultProbeTimeoutMs = 1000 * 60 * 60 * 24;
const {isArray} = Array;
const isIgnoreFailure = reason => reason === 'TemporaryChannelFailure';
const isMtokens = n => typeof n === 'string' && /^\d+$/.test(n);
const isPublicKey = n => /^[0-9A-F]{66}$/i.test(n);
const isNotFound = err => isArray(err) && err[1] === 'TargetNotFoundError';
const {nextTick} = process;

/** Subscribe to a probe attempt

  Requires `offchain:write` permission

  Requires `signer:generate` permission when a blinded path in `paths` starts
  at the node itself

  Preferred `confidence` is not supported on LND 0.14.5 and below

  `paths` are blinded paths. If using, `destination` is not required.

  {
    [cltv_delta]: <Final CLTV Delta Number>
    [confidence]: <Preferred Route Confidence Number Out of One Million Number>
    [destination]: <Destination Public Key Hex String>
    [features]: [{
      bit: <Feature Bit Number>
    }]
    [ignore]: [{
      from_public_key: <Public Key Hex String>
      [to_public_key]: <To Public Key Hex String>
    }]
    [incoming_peer]: <Incoming Peer Public Key Hex String>
    lnd: <Authenticated LND API Object>
    [max_fee]: <Maximum Fee Tokens Number>
    [max_fee_mtokens]: <Maximum Fee Millitokens to Probe String>
    [max_timeout_height]: <Maximum CLTV Timeout Height Number>
    [messages]: [{
      type: <Message To Final Destination Type Number String>
      value: <Message To Final Destination Raw Value Hex Encoded String>
    }]
    [mtokens]: <Millitokens to Probe String>
    [outgoing_channel]: <Outgoing Channel Id String>
    [outgoing_channels]: [<Outgoing Channel Ids String>]
    [path_timeout_ms]: <Skip Individual Path Attempt After Milliseconds Number>
    [paths]: [{
      base_fee_mtokens: <Accumulated Base Fee Millitokens String>
      cltv_delta: <Accumulated CLTV Expiry Delta Number>
      fee_rate: <Accumulated Fee Rate Millitokens Per Million Number>
      hops: [{
        encrypted_data: <Encrypted Recipient Data Hex String>
        relay_key: <Relaying Node Public Key Hex String>
      }]
      [introduction_node]: <Introduction Node Public Key Hex String>
      key: <First Hop Path Key Public Key Hex String>
      [max_htlc_mtokens]: <Maximum HTLC Millitokens String>
      [min_htlc_mtokens]: <Minimum HTLC Millitokens String>
    }]
    [payment]: <Payment Identifier Hex String>
    [probe_timeout_ms]: <Fail Entire Probe After Milliseconds Number>
    [routes]: [[{
      [base_fee_mtokens]: <Base Routing Fee In Millitokens String>
      [channel]: <Standard Format Channel Id String>
      [cltv_delta]: <CLTV Blocks Delta Number>
      [fee_rate]: <Fee Rate In Millitokens Per Million Number>
      public_key: <Forward Edge Public Key Hex String>
    }]]
    [tokens]: <Tokens to Probe Number>
    [total_mtokens]: <Total Millitokens Across Paths String>
  }

  @returns
  <Probe Subscription Event Emitter Object>

  @event 'error'
  [<Failure Code Number>, <Failure Message String>]

  @event 'probe_success'
  {
    route: {
      [confidence]: <Route Confidence Score Out Of One Million Number>
      fee: <Total Fee Tokens To Pay Number>
      fee_mtokens: <Total Fee Millitokens To Pay String>
      hops: [{
        channel: <Standard Format Channel Id String>
        [encrypted_data]: <Blinded Path Encrypted Data Hex String>
        fee: <Fee Number>
        fee_mtokens: <Fee Millitokens String>
        forward: <Forward Tokens Number>
        forward_mtokens: <Forward Millitokens String>
        [path_key]: <Blinded Path Key Hex String>
        public_key: <Public Key Hex String>
        timeout: <Timeout Block Height Number>
      }]
      [messages]: [{
        type: <Message Type Number String>
        value: <Message Raw Value Hex Encoded String>
      }]
      mtokens: <Total Millitokens To Pay String>
      [payment]: <Payment Identifier Hex String>
      safe_fee: <Payment Forwarding Fee Rounded Up Tokens Number>
      safe_tokens: <Payment Sent Tokens Rounded Up Number>
      timeout: <Expiration Block Height Number>
      tokens: <Total Tokens To Pay Number>
      [total_mtokens]: <Total Millitokens String>
    }
  }

  @event 'probing'
  {
    route: {
      [confidence]: <Route Confidence Score Out Of One Million Number>
      fee: <Total Fee Tokens To Pay Number>
      fee_mtokens: <Total Fee Millitokens To Pay String>
      hops: [{
        channel: <Standard Format Channel Id String>
        fee: <Fee Number>
        fee_mtokens: <Fee Millitokens String>
        forward: <Forward Tokens Number>
        forward_mtokens: <Forward Millitokens String>
        public_key: <Public Key Hex String>
        timeout: <Timeout Block Height Number>
      }]
      [messages]: [{
        type: <Message Type Number String>
        value: <Message Raw Value Hex Encoded String>
      }]
      mtokens: <Total Millitokens To Pay String>
      [payment]: <Payment Identifier Hex String>
      safe_fee: <Payment Forwarding Fee Rounded Up Tokens Number>
      safe_tokens: <Payment Sent Tokens Rounded Up Number>
      timeout: <Expiration Block Height Number>
      tokens: <Total Tokens To Pay Number>
      [total_mtokens]: <Total Millitokens String>
    }
  }

  @event 'routing_failure'
  {
    [channel]: <Standard Format Channel Id String>
    index: <Failure Index Number>
    [mtokens]: <Millitokens String>
    [policy]: {
      base_fee_mtokens: <Base Fee Millitokens String>
      cltv_delta: <Locktime Delta Number>
      fee_rate: <Fees Charged in Millitokens Per Million Number>
      [is_disabled]: <Channel is Disabled Bool>
      max_htlc_mtokens: <Maximum HLTC Millitokens Value String>
      min_htlc_mtokens: <Minimum HTLC Millitokens Value String>
      [public_key]: <Public Key Hex String>
      [updated_at]: <Updated At ISO 8601 Date String>
    }
    [public_key]: <Public Key Hex String>
    reason: <Failure Reason String>
    route: {
      [confidence]: <Route Confidence Score Out Of One Million Number>
      fee: <Total Fee Tokens To Pay Number>
      fee_mtokens: <Total Fee Millitokens To Pay String>
      hops: [{
        channel: <Standard Format Channel Id String>
        fee: <Fee Number>
        fee_mtokens: <Fee Millitokens String>
        forward: <Forward Tokens Number>
        forward_mtokens: <Forward Millitokens String>
        public_key: <Public Key Hex String>
        timeout: <Timeout Block Height Number>
      }]
      [messages]: [{
        type: <Message Type Number String>
        value: <Message Raw Value Hex Encoded String>
      }]
      mtokens: <Total Millitokens To Pay String>
      [payment]: <Payment Identifier Hex String>
      safe_fee: <Payment Forwarding Fee Rounded Up Tokens Number>
      safe_tokens: <Payment Sent Tokens Rounded Up Number>
      timeout: <Expiration Block Height Number>
      tokens: <Total Tokens To Pay Number>
      [total_mtokens]: <Total Millitokens String>
    }
    [update]: {
      chain: <Chain Id Hex String>
      channel_flags: <Channel Flags Number>
      extra_opaque_data: <Extra Opaque Data Hex String>
      message_flags: <Message Flags Number>
      signature: <Channel Update Signature Hex String>
    }
  }
*/
module.exports = args => {
  if (!args.paths && !isPublicKey(args.destination)) {
    throw new Error('ExpectedDestinationPublicKeyToSubscribeToProbe');
  }

  if (!!args.paths && (!isArray(args.paths) || !args.paths.length)) {
    throw new Error('ExpectedArrayOfBlindedPathsToSubscribeToProbe');
  }

  if (!!args.paths && !args.paths.every(isBlindedPath)) {
    throw new Error('ExpectedValidBlindedPathsToSubscribeToProbe');
  }

  if (!!args.paths && !!args.messages && !!args.messages.length) {
    throw new Error('ExpectedNoMessagesToProbeToBlindedPaths');
  }

  if (!!args.paths && !!args.payment) {
    throw new Error('ExpectedNoPaymentIdentifierToProbeToBlindedPaths');
  }

  if (!!args.paths && !!args.routes && !!args.routes.length) {
    throw new Error('ExpectedNoRouteHintsToProbeToBlindedPaths');
  }

  if (!!args.ignore && !isArray(args.ignore)) {
    throw new Error('ExpectedIgnoreEdgesArrayInProbeSubscription');
  }

  if (!isLnd({lnd: args.lnd, method: 'sendToRouteV2', type: 'router'})) {
    throw new Error('ExpectedRouterRpcToSubscribeToProbe');
  }

  const {mtokens} = mtokensAmount({
    mtokens: args.mtokens,
    tokens: args.tokens,
  });

  if (!mtokens) {
    throw new Error('ExpectedTokenAmountToSubscribeToProbe');
  }

  const maxFee = !args.paths ? {} : mtokensAmount({
    mtokens: args.max_fee_mtokens,
    tokens: args.max_fee,
  });

  if (maxFee.mtokens !== undefined && !isMtokens(maxFee.mtokens)) {
    throw new Error('ExpectedMaxFeeMillitokensToProbeToBlindedPaths');
  }

  if (!isAmount(mtokens)) {
    throw new Error('ExpectedValidAmountToSubscribeToProbe');
  }

  if (!isAmount(args.max_fee_mtokens)) {
    throw new Error('ExpectedValidMaxFeeToSubscribeToProbe');
  }

  if (!isAmount(args.total_mtokens)) {
    throw new Error('ExpectedValidTotalAmountToSubscribeToProbe');
  }

  // Probing to a destination looks for a route directly to the destination
  const destinationTargets = !!args.paths ? [] : [{
    mtokens,
    cltv_delta: args.cltv_delta,
    destination: args.destination,
    features: args.features,
    max_fee: args.max_fee,
    max_fee_mtokens: args.max_fee_mtokens,
    messages: args.messages,
    payment: args.payment,
    routes: args.routes,
    total_mtokens: args.total_mtokens,
  }];

  // Probing to a blinded path looks for a route to the path introduction node
  const pathTargets = !args.paths ? {targets: []} : targetsForBlindedPaths({
    mtokens,
    paths: args.paths,
  });

  const emitter = new EventEmitter();
  const ignore = [];
  let isErrored = false;
  let isTimedOut = false;
  let targetIndex = Number();
  let targets = destinationTargets.concat(pathTargets.targets);
  const temporaryChannelFailures = [];

  let isFinal = !targets.length;

  if (!!args.ignore) {
    args.ignore.forEach(n => ignore.push({
      from_public_key: n.from_public_key,
      to_public_key: n.to_public_key,
    }));
  }

  const emitError = err => {
    if (isErrored || !emitter.listenerCount('error')) {
      return;
    }

    // Safeguard against returning multiple errors
    isErrored = true;

    return emitter.emit('error', err);
  };

  const emitSuccess = ({route, target}) => {
    // Exit early when the probe was to the destination directly
    if (!target.path) {
      return emitSubscriptionEvent({
        emitter,
        data: {route},
        event: 'probe_success',
      });
    }

    // The route to the introduction node is continued into the blinded path
    try {
      const extended = routeIntoBlindedPath({
        mtokens,
        route,
        path: target.path,
        total_mtokens: args.total_mtokens,
      });

      return emitSubscriptionEvent({
        emitter,
        data: {route: extended.route},
        event: 'probe_success',
      });
    } catch (err) {
      return emitError([503, 'FailedToExtendRouteIntoBlindedPath', {err}]);
    }
  };

  const probeTimeout = setTimeout(() => {
    isFinal = true;
    isTimedOut = true;

    emitError([503, 'ProbeTimeout']);

    emitter.emit('end');

    return;
  },
  args.probe_timeout_ms || defaultProbeTimeoutMs);

  // Finish the probe, emitting the error that ended it when there is one
  const finish = err => {
    // Exit early when the probe timed out
    if (!!isTimedOut) {
      return;
    }

    clearTimeout(probeTimeout);

    if (!!err) {
      emitError(err);
    }

    emitter.emit('end');

    return;
  };

  // Try routes to the targets, with the identity key when it is already known
  const probe = key => asyncWhilst(
    cbk => nextTick(() => cbk(null, !isFinal)),
    cbk => {
      const target = targets[targetIndex];

      return asyncAuto({
        // Get public key
        getInfo: cbk => {
          // Exit early when the public key is already known
          if (!!key) {
            return cbk(null, {public_key: key});
          }

          return getIdentity({lnd: args.lnd}, cbk);
        },

        // Get the next route
        getNextRoute: cbk => {
          return getRouteToDestination({
            cltv_delta: target.cltv_delta,
            confidence: args.confidence,
            destination: target.destination,
            features: target.features,
            ignore: ignore.concat(temporaryChannelFailures),
            incoming_peer: args.incoming_peer,
            lnd: args.lnd,
            max_fee: target.max_fee,
            max_fee_mtokens: target.max_fee_mtokens,
            max_timeout_height: args.max_timeout_height,
            messages: target.messages,
            mtokens: target.mtokens,
            outgoing_channel: args.outgoing_channel,
            outgoing_channels: args.outgoing_channels,
            payment: target.payment,
            routes: target.routes,
            total_mtokens: target.total_mtokens,
          },
          (err, res) => {
            // A blinded path introduction node may not be present in the graph
            if (!!err && !!target.path && isNotFound(err)) {
              return cbk(null, {});
            }

            return cbk(err, res);
          });
        },

        // Attempt paying the route
        attemptRoute: [
          'getNextRoute',
          'getInfo',
          ({getInfo, getNextRoute}, cbk) =>
        {
          const routes = [getNextRoute.route].filter(n => !!n);

          if (!routes.length) {
            return cbk(null, {});
          }

          let currentRoute;
          const sub = subscribeToPayViaRoutes({routes, lnd: args.lnd});

          sub.on('paying', ({route}) => {
            currentRoute = route;

            return emitter.emit('probing', {route});
          });

          const next = () => {
            sub.removeAllListeners();

            return cbk(null, {});
          };

          const routeTimeout = setTimeout(() => {
            const [lastHop, penultimate] = currentRoute.hops.slice().reverse();

            const from = penultimate || getInfo;

            // Ignore the final pair
            currentRoute.hops.forEach(hop => {
              return ignore.push({
                from_public_key: from.public_key,
                to_public_key: hop.public_key,
              });
            });

            return next();
          },
          args.path_timeout_ms || defaultPathTimeoutMs);

          sub.on('routing_failure', failure => {
            if (failure.index === failure.route.hops.length) {
              isFinal = true;
            }

            // Exit early when the probe timed out
            if (!!isTimedOut) {
              return;
            }

            // Exit early when the probe found a completed route
            if (!!isFinal) {
              return emitSuccess({target, route: failure.route});
            }

            if (!!failure.index && isIgnoreFailure(failure.reason)) {
              const from = failure.route.hops[failure.index - 1];
              const to = failure.route.hops[failure.index];

              temporaryChannelFailures.push({
                from_public_key: from.public_key,
                to_public_key: to.public_key,
              });
            }

            emitter.emit('routing_failure', {
              channel: failure.channel,
              index: failure.index,
              mtokens: failure.mtokens,
              policy: failure.policy || undefined,
              public_key: failure.public_key,
              reason: failure.reason,
              route: failure.route,
              update: failure.update,
            });

            return;
          });

          // Probing finished
          sub.on('end', () => {
            clearTimeout(routeTimeout);

            return next();
          });

          sub.on('error', err => {
            if (!!isTimedOut) {
              return;
            }

            return emitError(err);
          });

          return;
        }],
      },
      (err, res) => {
        if (!!err) {
          return cbk(err);
        }

        if (!!isFinal) {
          return cbk();
        }

        // Move on to the next target when there are no more routes to try
        if (!res.getNextRoute.route) {
          targetIndex++;

          isFinal = !targets[targetIndex];
        }

        return cbk();
      });
    },
    finish,
  );

  asyncAuto({
    // Wait for subscribers to the probe events
    waitForSubscribers: cbk => nextTick(cbk),

    // Get the identity key of the node when probing to blinded paths
    getKey: ['waitForSubscribers', ({}, cbk) => {
      // Exit early when there are no blinded paths to probe to
      if (!pathTargets.targets.length) {
        return cbk(null, {});
      }

      return getIdentity({lnd: args.lnd}, cbk);
    }],

    // Step past the node in blinded paths that start at the node
    stepPastSelf: ['getKey', ({getKey}, cbk) => {
      const id = getKey.public_key;

      // Exit early when there is no blinded path that starts at the node
      if (!targets.some(n => !!n.path && n.destination === id)) {
        return cbk();
      }

      return asyncMapSeries(targets, (target, cbk) => {
        return targetPastSelf({id, mtokens, target, lnd: args.lnd}, cbk);
      },
      cbk);
    }],

    // The targets to probe are the targets past the node
    targetsPastSelf: ['stepPastSelf', ({stepPastSelf}, cbk) => {
      // Exit early when no paths were stepped past the node
      if (!stepPastSelf) {
        return cbk();
      }

      // Paths that cannot be stepped past the node are left out
      targets = stepPastSelf.map(n => n.target).filter(n => !!n);

      if (!targets.length) {
        return cbk([503, 'FailedToStepPastOwnNodeInBlindedPaths']);
      }

      return cbk();
    }],

    // Leave out blinded paths with fees beyond the max fee
    limitFees: ['targetsPastSelf', ({}, cbk) => {
      // Exit early when there is no max fee
      if (maxFee.mtokens === undefined) {
        return cbk();
      }

      const max = BigInt(maxFee.mtokens);

      // The path fee is what is sent to a path beyond the amount to deliver
      const pathFee = target => BigInt(target.mtokens) - BigInt(mtokens);

      // The max fee left after the path fee is the max fee of the route to it
      targets = targets.filter(n => pathFee(n) <= max).map(target => ({
        cltv_delta: target.cltv_delta,
        destination: target.destination,
        max_fee_mtokens: (max - pathFee(target)).toString(),
        mtokens: target.mtokens,
        path: target.path,
      }));

      // A probe has nothing to try when no paths are within the max fee
      if (!targets.length) {
        isFinal = true;
      }

      return cbk();
    }],
  },
  (err, res) => {
    // Exit early when the probe cannot start
    if (!!err) {
      return finish(err);
    }

    return probe(res.getKey.public_key);
  });

  return emitter;
};
