const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');

const method = './../../grpc/listener_failure_message';

const listenerFailureMessage = require(method);

const unreadable = new Proxy({}, {get: () => { throw new Error('Proxy'); }});

const tests = [
  {
    args: {},
    description: 'Nothing thrown is reported as a listener failure',
    expected: {message: 'UnexpectedSubscriptionListenerError'},
  },
  {
    args: {thrown: null},
    description: 'A thrown null is reported as a listener failure',
    expected: {message: 'UnexpectedSubscriptionListenerError'},
  },
  {
    args: {thrown: 'text'},
    description: 'A thrown string is reported as a listener failure',
    expected: {message: 'UnexpectedSubscriptionListenerError'},
  },
  {
    args: {thrown: {message: 123}},
    description: 'A message that is not a string is not reported',
    expected: {message: 'UnexpectedSubscriptionListenerError'},
  },
  {
    args: {thrown: new Error()},
    description: 'An empty message is not reported',
    expected: {message: 'UnexpectedSubscriptionListenerError'},
  },
  {
    args: {thrown: {get message() { throw new Error('Getter'); }}},
    description: 'A message that cannot be read is not reported',
    expected: {message: 'UnexpectedSubscriptionListenerError'},
  },
  {
    args: {thrown: unreadable},
    description: 'A proxy that cannot be read is not reported',
    expected: {message: 'UnexpectedSubscriptionListenerError'},
  },
  {
    args: {thrown: new Error('ListenerFailure')},
    description: 'An error message is reported',
    expected: {message: 'ListenerFailure'},
  },
];

tests.forEach(({args, description, expected}) => {
  return test(description, (t, end) => {
    deepStrictEqual(listenerFailureMessage(args), expected, 'Got message');

    return end();
  });
});
