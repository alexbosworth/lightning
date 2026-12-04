const {deepStrictEqual} = require('node:assert/strict');
const test = require('node:test');
const {throws} = require('node:assert/strict');

const {subscribeToPastPayment} = require('./../../../');
const {subscriptionEvents} = require('./../macros');

const id = Buffer.alloc(32).toString('hex');
const listenerFailure = {event: 'error', data: [503, 'ListenerFailure']};
const makeLnd = ({stream}) => ({router: {trackPaymentV2: () => stream}});
const missingPayment = {details: 'payment isn\'t initiated'};
const rpcError = new Error('Unavailable');
const streamError = [503, 'TestStreamError'];

const canceledPayment = {
  failure_reason: 'FAILURE_REASON_CANCELED',
  payment_hash: id,
  status: 'FAILED',
};

const failed = {
  event: 'failed',
  data: {
    id,
    is_canceled: true,
    is_insufficient_balance: false,
    is_invalid_payment: false,
    is_pathfinding_timeout: false,
    is_route_not_found: false,
  },
};

const tests = [
  {
    args: {},
    description: 'The id of a past payment is required',
    error: 'ExpectedIdOfPastPaymentToSubscribeTo',
  },
  {
    args: {id},
    description: 'LND is required',
    error: 'ExpectedAuthenticatedLndToSubscribeToPastPaymentStatus',
  },
  {
    args: {id},
    description: 'A payment that was never initiated is reported as missing',
    expected: {events: [{event: 'error', data: [404, 'SentPaymentNotFound']}]},
    stream: [['error', missingPayment]],
  },
  {
    args: {id},
    description: 'A normalized error is passed through',
    expected: {events: [{event: 'error', data: streamError}]},
    stream: [['error', streamError]],
  },
  {
    args: {id},
    description: 'Unexpected stream errors preserve the original RPC error',
    expected: {
      events: [{
        event: 'error',
        data: [503, 'UnexpectedGetPaymentError', {err: rpcError}],
      }],
    },
    stream: [['error', rpcError]],
  },
  {
    args: {id},
    description: 'Stream errors are ignored without an error listener',
    expected: {events: [{event: 'end', data: undefined}]},
    listening: ['end'],
    stream: [['error', rpcError], ['end']],
  },
  {
    args: {id},
    description: 'Payment updates continue after a listener throws',
    expected: {
      cancels: ['cancel'],
      events: [failed, listenerFailure, failed, listenerFailure],
    },
    removing: ['failed'],
    stream: [['data', canceledPayment], ['data', canceledPayment]],
    throwing: ['failed'],
  },
];

tests.forEach(({args, description, error, expected, ...scenario}) => {
  return test(description, async () => {
    if (!!error) {
      throws(() => subscribeToPastPayment(args), new Error(error), 'Got err');

      return;
    }

    const got = await subscriptionEvents({
      ...scenario,
      events: ['end', 'error', 'failed'],
      subscribe: stream => subscribeToPastPayment({
        ...args,
        lnd: makeLnd({stream}),
      }),
    });

    deepStrictEqual(got, {cancels: [], ...expected}, 'Got expected events');

    return;
  });
});
