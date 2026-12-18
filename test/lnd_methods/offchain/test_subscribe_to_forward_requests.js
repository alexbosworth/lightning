const {createHash} = require('node:crypto');
const {deepStrictEqual} = require('node:assert').strict;
const EventEmitter = require('node:events');
const test = require('node:test');
const {throws} = require('node:assert').strict;

const {hopFailure} = require('./../../../lnd_requests');
const {paymentOnion} = require('./../fixtures');
const {subscribeToForwardRequests} = require('./../../../');
const {subscriptionEvents} = require('./../macros');

const canceled = {code: 1, details: 'Cancelled on client'};
const circuitKey = {chan_id: '1', htlc_id: '0'};
const ended = [503, 'ExpectedOpenStreamToResolveForwardRequest'];
const err = 'err';
const fail = {action: 'FAIL', incoming_circuit_key: circuitKey};
const [finalSecret] = paymentOnion.secrets.slice().reverse();
const forwardRequest = 'forward_request';
const preimage = Buffer.alloc(32);
const resume = {action: 'RESUME', incoming_circuit_key: circuitKey};

const hash = createHash('sha256').update(preimage).digest();
const secret = preimage.toString('hex');
const settle = {preimage, action: 'SETTLE', incoming_circuit_key: circuitKey};

const makeForwardRequest = overrides => {
  const request = {
    custom_records: {},
    incoming_amount_msat: '2000000',
    incoming_circuit_key: circuitKey,
    incoming_expiry: 100,
    onion_blob: Buffer.alloc(1),
    outgoing_amount_msat: '1999000',
    outgoing_expiry: 90,
    outgoing_requested_chan_id: '2',
    payment_hash: hash,
  };

  Object.keys(overrides).forEach(k => request[k] = overrides[k]);

  return request;
};
const request = {
  cltv_delta: 10,
  fee: 1,
  fee_mtokens: '1000',
  hash: hash.toString('hex'),
  in_channel: '0x0x1',
  in_payment: 0,
  messages: [],
  mtokens: '1999000',
  onion: '00',
  out_channel: '0x0x2',
  out_public_key: undefined,
  timeout: 100,
  tokens: 1999,
};

// A resolution of a forward that is resolved fails as already resolved
const alreadyResolved = action => {
  return [action, [400, 'UnexpectedResolutionOfResolvedForwardRequest']];
};

// The emitted request with the failures of its resolutions
const emitted = overrides => {
  const data = {...request, failures: [], ...overrides};

  return {data, event: forwardRequest};
};

// The current block is announced after subscribing to blocks
const blocks = () => {
  const emitter = new EventEmitter();

  emitter.cancel = () => {};

  setImmediate(() => {
    return emitter.emit('data', {hash: Buffer.alloc(32), height: 800000});
  });

  return emitter;
};

// A resolution of a forward that fails to send to LND
const notSent = action => {
  return [action, [503, 'UnexpectedErrorWritingForwardResolution', {err}]];
};

// A forward of the payment onion to its final hop
const finalHopForward = makeForwardRequest({
  onion_blob: Buffer.from(paymentOnion.final_onion, 'hex'),
  payment_hash: Buffer.from(paymentOnion.hash, 'hex'),
});

// The failure of the final hop of the payment onion
const finalHopFailure = hopFailure({
  hash: paymentOnion.hash,
  height: 800000,
  onion: paymentOnion.final_onion,
  secrets: [finalSecret],
});

// Resolve a request as its case says, in order, leaving the request details
const resolveRequest = ({cancel, resolving, unlisten}) => {
  return ({accept, reject, settle, ...request}) => {
    const actions = {accept, cancel, reject, settle, unlisten};
    const failures = [];

    // The first resolution is made before the listener returns
    (resolving || []).reduce((resolved, [action, args]) => {
      const failed = err => failures.push([action, err]);

      return resolved.then(async () => actions[action](args)).catch(failed);
    },
    {then: start => start()});

    return {...request, failures};
  };
};

// Record writes as well as events and cancellation for a forward subscription
const forwardRequestEvents = async ({args, failing_writes, ...scenario}) => {
  const failing = failing_writes || Number();
  const subscription = {};
  const writes = [];

  const cancel = () => subscription.emitter.cancel();

  // A listener can remove every listener while it holds a forward
  const unlisten = async () => {
    return ['error', forwardRequest].forEach(event => {
      return subscription.emitter.removeAllListeners(event);
    });
  };

  const got = await subscriptionEvents({
    ...scenario,
    events: ['error', forwardRequest],
    handling: {
      [forwardRequest]: resolveRequest({cancel, unlisten, ...scenario}),
    },
    subscribe: stream => {
      // The first writes of a case fail to send
      stream.write = (write, cbk = () => {}) => {
        writes.push(write);

        return cbk(writes.length > failing ? undefined : err);
      };

      subscription.emitter = subscribeToForwardRequests({
        ...args,
        lnd: {
          chain: {registerBlockEpochNtfn: blocks},
          router: {htlcInterceptor: () => stream},
        },
      });

      stream.on('cancel', cancel);

      return subscription.emitter;
    },
  });

  return {...got, writes};
};

const tests = [
  {
    args: {},
    description: 'An LND object is required to subscribe to forward requests',
    error: 'ExpectedAuthenticatedLndToSubscribeToForwardRequests',
  },
  {
    args: {},
    description: 'A forward request is emitted',
    expected: {
      events: [emitted({}), {event: 'error', data: 'err'}],
      writes: [resume],
    },
    resolving: [['accept']],
    stream: [['data', makeForwardRequest({})], ['error', 'err']],
  },
  {
    args: {},
    description: 'A request to forward more than received is left to LND',
    expected: {events: [], writes: [resume]},
    stream: [['data', makeForwardRequest({outgoing_amount_msat: '2000500'})]],
  },
  {
    args: {},
    description: 'A request with an outbound CLTV past inbound is left to LND',
    expected: {events: [], writes: [resume]},
    stream: [['data', makeForwardRequest({outgoing_expiry: 101})]],
  },
  {
    args: {},
    description: 'An invalid forward request is rejected with an error',
    expected: {
      events: [{
        event: 'error',
        data: [503, 'ExpectedCustomRecordsInRpcForwardRequest'],
      }],
      writes: [fail],
    },
    stream: [['data', {incoming_circuit_key: circuitKey}]],
  },
  {
    args: {},
    description: 'An invalid forward request is rejected without a listener',
    expected: {events: [], writes: [fail]},
    listening: [forwardRequest],
    stream: [['data', {incoming_circuit_key: circuitKey}], ['error', 'err']],
  },
  {
    args: {},
    description: 'A throwing listener fails the HTLC back and is reported',
    expected: {
      events: [
        emitted({}),
        {event: 'error', data: [503, 'ListenerFailure']},
        emitted({}),
        {event: 'error', data: [503, 'ListenerFailure']},
      ],
      writes: [fail, fail],
    },
    stream: [
      ['data', makeForwardRequest({})],
      ['data', makeForwardRequest({})],
    ],
    throwing: [forwardRequest],
  },
  {
    args: {},
    description: 'A throwing listener does not fail back a resolved forward',
    expected: {
      events: [emitted({}), {event: 'error', data: [503, 'ListenerFailure']}],
      writes: [resume],
    },
    resolving: [['accept']],
    stream: [['data', makeForwardRequest({})]],
    throwing: [forwardRequest],
  },
  {
    args: {},
    description: 'A forward failed back for a throwing listener is resolved',
    expected: {
      events: [
        emitted({
          failures: [
            ['settle', [400, 'ExpectedPaymentSecretToSettleForwardRequest']],
            alreadyResolved('accept'),
          ],
        }),
        {event: 'error', data: [503, 'ListenerFailure']},
      ],
      writes: [fail],
    },
    resolving: [['settle'], ['accept']],
    stream: [['data', makeForwardRequest({})]],
    throwing: [forwardRequest],
  },
  {
    args: {},
    description: 'A throwing listener fails back a forward not rejected',
    expected: {
      events: [
        emitted({
          failures: [[
            'reject',
            [400, 'UnexpectedHeightForFailureCodeToRejectForward'],
          ]],
        }),
        {event: 'error', data: [503, 'ListenerFailure']},
      ],
      writes: [fail],
    },
    resolving: [['reject', {failure_height: 800000}]],
    stream: [['data', makeForwardRequest({})]],
    throwing: [forwardRequest],
  },
  {
    args: {},
    description: 'A throwing listener fails back a forward not accepted',
    expected: {
      events: [
        emitted({failures: [notSent('accept')]}),
        {event: 'error', data: [503, 'ListenerFailure']},
      ],
      writes: [resume, fail],
    },
    failing_writes: 1,
    resolving: [['accept']],
    stream: [['data', makeForwardRequest({})]],
    throwing: [forwardRequest],
  },
  {
    args: {},
    description: 'A forward stays held when its resolution is not sent',
    expected: {
      events: [emitted({
        failures: [notSent('accept'), notSent('reject'), notSent('settle')],
      })],
      writes: [resume, fail, settle, resume],
    },
    failing_writes: 3,
    resolving: [['accept'], ['reject'], ['settle', {secret}], ['accept']],
    stream: [['data', makeForwardRequest({})]],
  },
  {
    args: {},
    description: 'A forward is not resolved after the stream ended',
    expected: {
      events: [
        emitted({
          failures: [
            ['settle', [400, 'ExpectedPaymentSecretToSettleForwardRequest']],
            ['accept', [503, 'ExpectedOpenStreamToResolveForwardRequest']],
          ],
        }),
        {event: 'error', data: err},
      ],
      writes: [],
    },
    resolving: [['settle'], ['accept']],
    stream: [['data', makeForwardRequest({})], ['error', err]],
  },
  {
    args: {},
    description: 'A forward is not rejected when the stream ends mid lookup',
    expected: {
      events: [emitted({
        failures: [
          ['reject', [503, 'ExpectedOpenStreamToResolveForwardRequest']],
        ],
        hash: paymentOnion.hash,
        onion: paymentOnion.final_onion,
      })],
      writes: [],
    },
    resolving: [['reject', {failure_authentication: [finalSecret]}]],
    stream: [['data', finalHopForward], ['end']],
  },
  {
    args: {},
    description: 'A listener that threw does not fail back on an ended stream',
    expected: {
      events: [
        emitted({
          failures: [
            ['reject', [503, 'ExpectedOpenStreamToResolveForwardRequest']],
          ],
          hash: paymentOnion.hash,
          onion: paymentOnion.final_onion,
        }),
        {event: 'error', data: [503, 'ListenerFailure']},
      ],
      writes: [],
    },
    resolving: [['reject', {failure_authentication: [finalSecret]}]],
    stream: [['data', finalHopForward], ['end']],
    throwing: [forwardRequest],
  },
  {
    args: {},
    description: 'A final hop rejection reports the current height',
    expected: {
      events: [emitted({
        hash: paymentOnion.hash,
        onion: paymentOnion.final_onion,
      })],
      writes: [{
        ...fail,
        failure_code: undefined,
        failure_message: finalHopFailure.failure_message,
      }],
    },
    resolving: [['reject', {failure_authentication: [finalSecret]}]],
    stream: [['data', finalHopForward]],
  },
  {
    args: {},
    description: 'A forward is resolved once',
    expected: {
      events: [emitted({
        failures: [
          alreadyResolved('accept'),
          alreadyResolved('reject'),
          alreadyResolved('reject'),
          alreadyResolved('settle'),
        ],
      })],
      writes: [resume],
    },
    resolving: [
      ['accept'],
      ['accept'],
      ['reject'],
      ['reject', {failure_reason: 'invalid_onion_key'}],
      ['settle', {secret}],
    ],
    stream: [['data', makeForwardRequest({})]],
  },
  {
    args: {},
    description: 'A forward is settled with the preimage of its hash',
    expected: {events: [emitted({})], writes: [settle]},
    resolving: [['settle', {secret}]],
    stream: [['data', makeForwardRequest({})]],
  },
  {
    args: {},
    description: 'A forward stays held when its settle secret is not valid',
    expected: {
      events: [emitted({
        failures: [
          ['settle', [400, 'ExpectedPaymentSecretToSettleForwardRequest']],
          ['settle', [400, 'ExpectedPaymentSecretToSettleForwardRequest']],
          [
            'settle',
            [400, 'ExpectedSecretForPaymentHashToSettleForwardRequest'],
          ],
        ],
      })],
      writes: [fail],
    },
    resolving: [
      ['settle'],
      ['settle', {secret: '00'}],
      ['settle', {secret: request.hash}],
      ['reject'],
    ],
    stream: [['data', makeForwardRequest({})]],
  },
  {
    args: {},
    description: 'Rejecting without failure arguments is a plain rejection',
    expected: {events: [emitted({})], writes: [fail]},
    resolving: [['reject', {}]],
    stream: [['data', makeForwardRequest({})]],
  },
  {
    args: {},
    description: 'Rejecting with undefined arguments is a plain rejection',
    expected: {events: [emitted({})], writes: [fail]},
    resolving: [['reject', {failure_reason: undefined}]],
    stream: [['data', makeForwardRequest({})]],
  },
  {
    args: {},
    description: 'A forward is rejected with a chosen failure code',
    expected: {
      events: [emitted({})],
      writes: [{
        ...fail,
        failure_code: 'INVALID_ONION_HMAC',
        failure_message: undefined,
      }],
    },
    resolving: [['reject', {failure_reason: 'invalid_onion_hmac'}]],
    stream: [['data', makeForwardRequest({})]],
  },
  {
    args: {},
    description: 'A forward stays held when a chosen failure is not valid',
    expected: {
      events: [emitted({
        failures: [[
          'reject',
          [400, 'UnexpectedHeightForFailureCodeToRejectForward'],
        ]],
      })],
      writes: [resume],
    },
    resolving: [['reject', {failure_height: 800000}], ['accept']],
    stream: [['data', makeForwardRequest({})]],
  },
  {
    args: {},
    description: 'A forward is rejected with a failure from the final hop',
    expected: {
      events: [emitted({
        hash: paymentOnion.hash,
        onion: paymentOnion.final_onion,
      })],
      writes: [{
        ...fail,
        failure_code: undefined,
        failure_message: finalHopFailure.failure_message,
      }],
    },
    resolving: [[
      'reject',
      {failure_authentication: [finalSecret], failure_height: 800000},
    ]],
    stream: [['data', finalHopForward]],
  },
  {
    args: {},
    description: 'Removing listeners keeps the stream open for a held forward',
    expected: {events: [emitted({})], writes: []},
    resolving: [['unlisten']],
    stream: [['data', makeForwardRequest({})]],
  },
  {
    args: {},
    description: 'The stream is canceled once a held forward is resolved',
    expected: {cancels: ['cancel'], events: [emitted({})], writes: [resume]},
    resolving: [['unlisten'], ['accept']],
    stream: [['data', makeForwardRequest({})]],
  },
  {
    args: {},
    description: 'A failed write can be retried after removing listeners',
    expected: {
      cancels: ['cancel'],
      events: [emitted({failures: [notSent('settle')]})],
      writes: [settle, settle],
    },
    failing_writes: 1,
    resolving: [['settle', {secret}], ['unlisten'], ['settle', {secret}]],
    stream: [['data', makeForwardRequest({})]],
  },
  {
    args: {},
    description: 'A consumer can cancel after giving up on a held forward',
    expected: {
      cancels: ['cancel'],
      events: [emitted({failures: [
        notSent('accept'),
        ['reject', [503, 'UnexpectedErrorRejectingForward', {err}]],
        notSent('settle'),
        ['accept', ended],
      ]})],
      writes: [resume, {
        ...fail,
        failure_code: 'INVALID_ONION_HMAC',
        failure_message: undefined,
      }, settle],
    },
    failing_writes: 3,
    resolving: [
      ['accept'],
      ['reject', {failure_reason: 'invalid_onion_hmac'}],
      ['settle', {secret}],
      ['unlisten'],
      ['cancel'],
      ['cancel'],
      ['accept'],
    ],
    stream: [['data', makeForwardRequest({})]],
  },
  {
    args: {},
    description: 'Cancellation stops delivery with listeners still attached',
    expected: {
      cancels: ['cancel'],
      events: [
        emitted({failures: [['reject', ended]]}),
        {data: canceled, event: 'error'},
      ],
      writes: [],
    },
    resolving: [['cancel'], ['reject']],
    stream: [
      ['data', makeForwardRequest({})],
      ['data', makeForwardRequest({})],
      ['error', canceled],
    ],
  },
  {
    args: {},
    description: 'Cancellation stops a rejection waiting on a height lookup',
    expected: {
      cancels: ['cancel'],
      events: [emitted({
        failures: [['reject', ended]],
        hash: paymentOnion.hash,
        onion: paymentOnion.final_onion,
      })],
      writes: [],
    },
    resolving: [['reject', {failure_authentication: [finalSecret]}]],
    stream: [['data', finalHopForward], ['cancel']],
  },
  {
    args: {},
    description: 'The stream is canceled once a held forward is failed back',
    expected: {cancels: ['cancel'], events: [emitted({})], writes: [fail]},
    resolving: [['unlisten']],
    stream: [['data', makeForwardRequest({})]],
    throwing: [forwardRequest],
  },
  {
    args: {},
    description: 'A forward without a listener to resolve it is resumed',
    expected: {events: [emitted({})], writes: [resume]},
    resolving: [['unlisten']],
    stream: [
      ['data', makeForwardRequest({})],
      ['data', makeForwardRequest({})],
    ],
  },
  {
    args: {},
    description: 'Removing the last request listener cancels the stream',
    expected: {cancels: ['cancel'], events: [], writes: []},
    removing: ['error', forwardRequest],
    stream: [],
  },
];

tests.forEach(({args, description, error, expected, ...scenario}) => {
  return test(description, async () => {
    if (!!error) {
      throws(() => subscribeToForwardRequests(args), new Error(error));

      return;
    }

    const got = await forwardRequestEvents({args, ...scenario});

    deepStrictEqual(got, {cancels: [], ...expected}, 'Events');

    return;
  });
});
