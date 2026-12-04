const EventEmitter = require('events');

const asyncDoUntil = require('async/doUntil');
const {chanFormat} = require('bolt07');

const {emitSubscriptionEvent} = require('./../../grpc');
const {forwardFromHtlcEvent} = require('./../../lnd_responses');
const {handleRemoveListener} = require('./../../grpc');
const {isLnd} = require('./../../lnd_requests');
const {resolutionFromHtlcEvent} = require('./../../lnd_responses');

const events = ['error', 'forward', 'resolved', 'restarting', 'subscribed'];
const forwardEvent = 'forward';
const method = 'subscribeHtlcEvents';
const resolvedEvent = 'resolved';
const restartForwardListenerDelayMs = 1e3;
const restartingEvent = 'restarting';
const subscribedEvent = 'subscribed';
const type = 'router';
const unknownFailureMessage = '2 UNKNOWN: unknown failure detail type: <nil>';
const updateEvents = ['forward', 'resolved', 'restarting', 'subscribed'];

/** Subscribe to HTLC events

  Requires `offchain:read` permission

  Note: LND 0.13.4 and below do not return `secret` for forwards

  {
    lnd: <Authenticated LND API Object>
  }

  @throws
  <Error>

  @returns
  <Subscription EventEmitter Object>

  @event 'error'
  <Error Object>

  @event 'forward'
  {
    at: <Forward Update At ISO 8601 Date String>
    [external_failure]: <Public Failure Reason String>
    [fee]: <Fee Tokens Charged Number>
    [fee_mtokens]: <Fee Millitokens Charged String>
    [in_channel]: <Inbound Standard Format Channel Id String>
    [in_payment]: <Inbound Channel Payment Id Number>
    [internal_failure]: <Private Failure Reason String>
    is_confirmed: <Forward Is Confirmed Bool>
    is_failed: <Forward Is Failed Bool>
    is_receive: <Is Receive Bool>
    is_send: <Is Send Bool>
    [mtokens]: <Sending Millitokens String>
    [out_channel]: <Outgoing Standard Format Channel Id String>
    [out_payment]: <Outgoing Channel Payment Id Number>
    [secret]: <Settled Preimage Hex String>
    [timeout]: <Forward Timeout at Height Number>
    [tokens]: <Sending Tokens Number>
  }

  // Final outcome of an incoming forward or receive, after its `forward`
  @event 'resolved'
  {
    at: <HTLC Resolved At ISO 8601 Date String>
    in_channel: <Inbound Standard Format Channel Id String>
    in_payment: <Inbound Channel Payment Id Number>
    is_onchain: <HTLC Was Resolved On Chain Bool>
    is_settled: <HTLC Was Settled Bool>
  }

  // Events stopped and are restarting: those until `subscribed` are missed
  @event 'restarting'

  // LND started sending events, also after a restart: none are replayed
  // Attach other listeners first: `once` on this alone cancels the stream
  @event 'subscribed'
*/
module.exports = ({lnd}) => {
  if (!isLnd({lnd, method, type})) {
    throw new Error('ExpectedAuthenticatedLndToSubscribeToForwards');
  }

  const emitter = new EventEmitter();

  const emitErr = err => {
    // Exit early when there are no error listeners
    if (!emitter.listenerCount('error')) {
      return;
    }

    return emitter.emit('error', err);
  };

  // Relay an HTLC event of the first stream or of a restarted stream
  const handleData = data => {
    // Exit early when LND signals the start of the events of a stream
    if (!!data && !!data.subscribed_event) {
      return emitSubscriptionEvent({emitter, event: subscribedEvent});
    }

    try {
      // Exit early when the event is the final outcome of an incoming HTLC
      if (!!data && !!data.final_htlc_event) {
        return emitSubscriptionEvent({
          emitter,
          data: resolutionFromHtlcEvent(data),
          event: resolvedEvent,
        });
      }

      return emitSubscriptionEvent({
        emitter,
        data: forwardFromHtlcEvent(data),
        event: forwardEvent,
      });
    } catch (err) {
      return emitErr([503, err.message]);
    }
  };

  const sub = lnd[type][method]({});

  // The stream that is open: the first stream, then its latest restart
  const live = {subscription: sub};

  // Terminate the open stream when all listeners are removed
  handleRemoveListener({
    emitter,
    events,
    subscription: {cancel: () => live.subscription.cancel()},
  });

  sub.on('data', handleData);

  sub.on('error', err => {
    sub.removeAllListeners();

    emitErr(err);

    // Signal that events are missed until the stream is restarted
    return emitSubscriptionEvent({emitter, event: restartingEvent});
  });

  asyncDoUntil(
    cbk => {
      if (!!sub.listenerCount('data')) {
        return setTimeout(cbk, restartForwardListenerDelayMs);
      }

      const subscription = lnd[type][method]({});

      live.subscription = subscription;

      subscription.on('data', handleData);

      subscription.on('error', err => {
        subscription.removeAllListeners();

        // The unknown failure message happens sometimes
        if (err.message !== unknownFailureMessage) {
          emitErr(err);
        }

        // Signal the restart, also for a failure that is not reported
        emitSubscriptionEvent({emitter, event: restartingEvent});

        return setTimeout(cbk, restartForwardListenerDelayMs);
      });
    },
    cbk => {
      // The subscription is over when nothing listens for HTLC updates
      const listening = updateEvents.filter(n => emitter.listenerCount(n));

      return cbk(null, !listening.length);
    },
    () => {
      emitter.emit('end', {});

      return;
    }
  );

  return emitter;
};
