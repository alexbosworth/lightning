const {deepEqual} = require('node:assert').strict;
const EventEmitter = require('node:events');
const test = require('node:test');
const {throws} = require('node:assert').strict;

const {emitSubscriptionEvent} = require('./../../grpc');

const runScenario = ({data, event, failure, listening, throwing}, t) => {
  const emitter = new EventEmitter();
  const errors = [];
  const events = [];
  const scheduled = [];
  const thrown = [];

  t.mock.method(global, 'setImmediate', callback => scheduled.push(callback));

  (listening || ['error', 'event']).forEach(name => {
    return emitter.on(name, data => {
      return name === 'error' ? errors.push(data) : events.push(data);
    });
  });

  (throwing || []).forEach(name => {
    const message = name === 'error'
      ? 'ErrorListenerFailure' : 'ListenerFailure';

    // A case can declare a failure that is thrown in place of an Error
    return emitter.on(name, () => {
      throw failure === undefined ? new Error(message) : failure;
    });
  });

  emitSubscriptionEvent({data, emitter, event});

  scheduled.forEach(callback => {
    try {
      return callback();
    } catch (err) {
      return thrown.push(err.message);
    }
  });

  return {errors, events, thrown};
};

const tests = [
  {
    args: {},
    description: 'An emitter is required',
    error: 'ExpectedEventEmitterToEmitSubscriptionEvent',
  },
  {
    args: {emitter: new EventEmitter()},
    description: 'An event name is required',
    error: 'ExpectedEventNameToEmitSubscriptionEvent',
  },
  {
    args: {data: {id: 1}, event: 'event'},
    description: 'An event is delivered to a listener',
    expected: {errors: [], events: [{id: 1}]},
  },
  {
    args: {data: {id: 1}, event: 'event'},
    description: 'A throwing listener is reported as an error',
    expected: {errors: [[503, 'ListenerFailure']], events: [{id: 1}]},
    throwing: ['event'],
  },
  {
    args: {data: {id: 1}, event: 'event'},
    description: 'A throwing listener is ignored without an error listener',
    expected: {errors: [], events: [{id: 1}]},
    listening: ['event'],
    throwing: ['event'],
  },
  {
    args: {data: {id: 1}, event: 'event'},
    description: 'A listener that throws null is reported as an error',
    expected: {
      errors: [[503, 'UnexpectedSubscriptionListenerError']],
      events: [{id: 1}],
    },
    failure: null,
    throwing: ['event'],
  },
  {
    args: {data: {id: 1}, event: 'event'},
    description: 'A thrown message that is not a string is not reported',
    expected: {
      errors: [[503, 'UnexpectedSubscriptionListenerError']],
      events: [{id: 1}],
    },
    failure: {message: 123},
    throwing: ['event'],
  },
  {
    args: {data: {id: 1}, event: 'event'},
    description: 'A thrown message that cannot be read is not reported',
    expected: {
      errors: [[503, 'UnexpectedSubscriptionListenerError']],
      events: [{id: 1}],
    },
    failure: {get message() { throw new Error('Getter'); }},
    throwing: ['event'],
  },
  {
    args: {data: {id: 1}, event: 'event'},
    description: 'An error listener exception is rethrown on a later turn',
    expected: {
      errors: [[503, 'ListenerFailure']],
      events: [{id: 1}],
      thrown: ['ErrorListenerFailure'],
    },
    throwing: ['error', 'event'],
  },
];

tests.forEach(({args, description, error, expected, ...scenario}) => {
  return test(description, (t, end) => {
    if (!!error) {
      throws(() => emitSubscriptionEvent(args), new Error(error), 'Got error');

      return end();
    }

    const got = runScenario({...args, ...scenario}, t);

    deepEqual(got, {thrown: [], ...expected}, 'Got expected emissions');

    return end();
  });
});
