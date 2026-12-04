const {deepStrictEqual} = require('node:assert').strict;
const EventEmitter = require('node:events');
const {promisify} = require('node:util');
const test = require('node:test');
const {throws} = require('node:assert').strict;

const {subscribeToForwards} = require('./../../../');
const {subscriptionEvents} = require('./../macros');

const delay = promisify(setTimeout);
const finalError = 'ExpectedFinalHtlcOffchainStatusToDeriveResolution';
const listenerFailure = {event: 'error', data: [503, 'ListenerFailure']};
const parseError = 'ExpectedHtlcEventTypeToDeriveForwardFromHtlcEvent';
const restartDelayMs = 1100;
const restarting = {event: 'restarting', data: undefined};
const subscribed = {event: 'subscribed', data: undefined};
const unknownFailure = '2 UNKNOWN: unknown failure detail type: <nil>';

const makeForwardResponse = () => {
  return {
    event_type: 'UNKNOWN',
    incoming_channel_id: '1',
    incoming_htlc_id: '0',
    outgoing_channel_id: '2',
    outgoing_htlc_id: '1',
    settle_event: {preimage: Buffer.alloc(0)},
    timestamp_ns: (1e6).toString(),
  };
};

const makeFinalResponse = overrides => {
  return {
    event_type: 'UNKNOWN',
    final_htlc_event: {offchain: true, settled: true, ...overrides},
    incoming_channel_id: '1',
    incoming_htlc_id: '0',
    outgoing_channel_id: '0',
    outgoing_htlc_id: '0',
    timestamp_ns: (2e6).toString(),
  };
};

// The resolution that is emitted for the final response
const makeResolved = overrides => {
  return {
    event: 'resolved',
    data: {
      at: '1970-01-01T00:00:00.002Z',
      in_channel: '0x0x1',
      in_payment: 0,
      is_onchain: false,
      is_settled: true,
      ...overrides,
    },
  };
};

// The forward that is emitted for the forward response
const forward = {
  event: 'forward',
  data: {
    at: '1970-01-01T00:00:00.001Z',
    cltv_delta: undefined,
    external_failure: undefined,
    fee: undefined,
    fee_mtokens: undefined,
    in_channel: '0x0x1',
    in_payment: 0,
    internal_failure: undefined,
    is_confirmed: true,
    is_failed: false,
    is_receive: false,
    is_send: false,
    mtokens: undefined,
    out_channel: '0x0x2',
    out_payment: 1,
    secret: undefined,
    timeout: undefined,
    tokens: undefined,
  },
};
const unreadable = {event: 'error', data: [503, parseError]};
const unreadableFinal = {event: 'error', data: [503, finalError]};

const tests = [
  {
    args: {},
    description: 'An LND object is required to subscribe to forwards',
    error: 'ExpectedAuthenticatedLndToSubscribeToForwards',
  },
  {
    args: {},
    description: 'Forwards are emitted and stream errors are relayed',
    expected: {
      events: [
        unreadable,
        forward,
        {event: 'error', data: new Error('err')},
        restarting,
      ],
    },
    stream: [
      ['data', {}],
      ['data', makeForwardResponse()],
      ['error', new Error('err')],
    ],
  },
  {
    args: {},
    description: 'Errors are ignored without an error listener',
    expected: {events: [forward]},
    listening: ['forward'],
    stream: [
      ['data', {}],
      ['data', makeForwardResponse()],
      ['error', new Error('err')],
    ],
  },
  {
    args: {},
    description: 'A throwing listener is reported without ending the stream',
    expected: {events: [forward, listenerFailure, forward, listenerFailure]},
    stream: [['data', makeForwardResponse()], ['data', makeForwardResponse()]],
    throwing: ['forward'],
  },
  {
    args: {},
    description: 'The final outcome of an incoming HTLC is emitted',
    expected: {
      events: [
        subscribed,
        forward,
        makeResolved({}),
        makeResolved({is_onchain: true, is_settled: false}),
      ],
    },
    stream: [
      ['data', {subscribed_event: {}}],
      ['data', makeForwardResponse()],
      ['data', makeFinalResponse({})],
      ['data', makeFinalResponse({offchain: false, settled: false})],
    ],
  },
  {
    args: {},
    description: 'A final outcome is not emitted as a forward',
    expected: {events: [forward]},
    listening: ['error', 'forward'],
    stream: [
      ['data', makeFinalResponse({})],
      ['data', makeForwardResponse()],
      ['data', makeFinalResponse({settled: false})],
    ],
  },
  {
    args: {},
    description: 'An unreadable final outcome is reported as an error',
    expected: {events: [unreadableFinal, makeResolved({})]},
    stream: [
      ['data', {final_htlc_event: {}}],
      ['data', makeFinalResponse({})],
    ],
  },
  {
    args: {},
    description: 'A throwing resolved listener does not end the stream',
    expected: {
      events: [
        makeResolved({}),
        listenerFailure,
        makeResolved({}),
        listenerFailure,
      ],
    },
    stream: [['data', makeFinalResponse({})], ['data', makeFinalResponse({})]],
    throwing: ['resolved'],
  },
  {
    args: {},
    description: 'The start of events is not emitted as a forward',
    expected: {events: [forward]},
    listening: ['error', 'forward', 'resolved'],
    stream: [
      ['data', {subscribed_event: {}}],
      ['data', makeForwardResponse()],
    ],
  },
  {
    args: {},
    description: 'A throwing subscribed listener does not end the stream',
    expected: {events: [subscribed, listenerFailure, forward]},
    stream: [
      ['data', {subscribed_event: {}}],
      ['data', makeForwardResponse()],
    ],
    throwing: ['subscribed'],
  },
  {
    args: {},
    description: 'A stream failure is not emitted as a forward',
    expected: {events: [forward, restarting]},
    listening: ['forward', 'restarting'],
    stream: [['data', makeForwardResponse()], ['error', new Error('err')]],
  },
  {
    args: {},
    description: 'A throwing restarting listener is reported as an error',
    expected: {
      events: [
        {event: 'error', data: new Error('err')},
        restarting,
        listenerFailure,
      ],
    },
    stream: [['error', new Error('err')]],
    throwing: ['restarting'],
  },
];

tests.forEach(({args, description, error, expected, ...scenario}) => {
  return test(description, async () => {
    if (!!error) {
      throws(() => subscribeToForwards(args), new Error(error), 'Got error');

      return;
    }

    // Removing the listeners cancels the stream and stops the restart loop
    const got = await subscriptionEvents({
      ...scenario,
      events: ['error', 'forward', 'resolved', 'restarting', 'subscribed'],
      removing: ['error', 'forward', 'resolved', 'restarting', 'subscribed'],
      subscribe: stream => {
        args.lnd = {router: {subscribeHtlcEvents: () => stream}};

        return subscribeToForwards(args);
      },
    });

    deepStrictEqual(got, {cancels: ['cancel'], ...expected}, 'Got events');

    return;
  });
});

// The subscription restarts itself after a stream failure, and both the
// first stream and the restarted streams survive a throwing listener
test('A failed stream is restarted after a delay', async () => {
  const errors = [];
  const forwards = [];
  const resolutions = [];
  const restarts = [];
  const starts = [];
  const cancels = [];
  const streams = [];

  // Every subscription is a new stream, an open one errors when canceled
  const makeStream = () => {
    const stream = new EventEmitter();

    stream.cancel = () => {
      // Exit early when the stream is over, canceling it reports nothing
      if (!stream.listenerCount('error')) {
        return;
      }

      cancels.push(streams.indexOf(stream));

      return setImmediate(() => stream.emit('error', new Error('Cancel')));
    };

    streams.push(stream);

    return stream;
  };

  // The stream of the latest subscription
  const live = () => streams[streams.length - 1];

  const sub = subscribeToForwards({
    lnd: {router: {subscribeHtlcEvents: ({}) => makeStream()}},
  });

  sub.on('error', err => errors.push(err));
  sub.on('forward', forward => forwards.push(forward));
  sub.on('resolved', resolution => resolutions.push(resolution));
  sub.on('restarting', () => restarts.push('restarting'));
  sub.on('subscribed', () => starts.push('subscribed'));

  // A throwing listener is a consumer defect and must not end the stream
  sub.on('forward', () => {
    throw new Error('ListenerFailure');
  });

  // Subscription bookkeeping events and unreadable events are not forwards
  live().emit('data', makeForwardResponse());
  live().emit('data', {subscribed_event: {}});
  live().emit('data', makeFinalResponse({}));
  live().emit('data', {});

  // A stream failure is reported and stops the stream
  live().emit('error', new Error('StreamFailure'));

  deepStrictEqual(live().listenerCount('data'), 0, 'Failed stream stopped');

  // After the restart delay the subscription is re-established
  await delay(restartDelayMs);

  deepStrictEqual(live().listenerCount('data'), 1, 'Subscription restarted');

  // A restarted stream relays events in the same way as the first stream
  live().emit('data', makeForwardResponse());
  live().emit('data', {subscribed_event: {}});
  live().emit('data', makeFinalResponse({settled: false}));
  live().emit('data', {});

  // A restarted stream failure is reported and restarts the stream again
  live().emit('error', new Error('RestartFailure'));

  deepStrictEqual(live().listenerCount('data'), 0, 'Restarted stream stopped');

  await delay(restartDelayMs);

  deepStrictEqual(live().listenerCount('data'), 1, 'Restarted again');

  // Without an error listener, errors are dropped rather than thrown
  sub.removeAllListeners('error');

  live().emit('data', {});

  // The known unknown failure on a restarted stream is not reported
  live().emit('error', new Error(unknownFailure));

  deepStrictEqual(live().listenerCount('data'), 0, 'Unknown failure stops');

  const ends = [];

  sub.on('end', () => ends.push(true));

  // A resolved listener alone keeps the subscription restarting
  sub.removeAllListeners('forward');
  sub.removeAllListeners('restarting');
  sub.removeAllListeners('subscribed');

  await delay(restartDelayMs);

  deepStrictEqual(live().listenerCount('data'), 1, 'Still subscribed');

  live().emit('error', new Error(unknownFailure));

  // A subscribed listener alone keeps the subscription restarting
  sub.on('subscribed', () => starts.push('subscribed'));
  sub.removeAllListeners('resolved');

  await delay(restartDelayMs);

  deepStrictEqual(live().listenerCount('data'), 1, 'Subscribed for starts');

  live().emit('error', new Error(unknownFailure));

  // A restarting listener alone keeps the subscription restarting
  sub.on('restarting', () => restarts.push('restarting'));
  sub.removeAllListeners('subscribed');

  await delay(restartDelayMs);

  deepStrictEqual(live().listenerCount('data'), 1, 'Subscribed for restarts');

  // Removing the last listener cancels the restarted stream, which ends it
  sub.removeAllListeners('restarting');

  await delay(restartDelayMs);

  deepStrictEqual(ends, [true], 'Subscription ended');
  deepStrictEqual(cancels, [streams.length - 1], 'Open stream is canceled');
  deepStrictEqual(resolutions, [
    makeResolved({}).data,
    makeResolved({is_settled: false}).data,
  ],
  'Got resolutions');
  deepStrictEqual(starts, ['subscribed', 'subscribed'], 'Got both starts');

  // Every stream failure is a restart, including the unreported failures
  deepStrictEqual(restarts, ['restarting', 'restarting', 'restarting'], 'Got');
  deepStrictEqual(forwards, [forward.data, forward.data], 'Got forwards');
  deepStrictEqual(errors, [
    [503, 'ListenerFailure'],
    [503, parseError],
    new Error('StreamFailure'),
    [503, 'ListenerFailure'],
    [503, parseError],
    new Error('RestartFailure'),
  ],
  'Got expected errors');

  sub.removeAllListeners();

  return;
});
