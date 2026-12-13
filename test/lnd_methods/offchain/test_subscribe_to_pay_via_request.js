const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');
const {throws} = require('node:assert').strict;

const {subscribeToPayViaRequest} = require('./../../../');
const {subscriptionEvents} = require('./../macros');

const makeLnd = ({stream}) => ({router: {sendPaymentV2: () => stream}});

const request = [
  'lntb1500n1pdn4czkpp5ugdqer05qrrxuchrzkcue94th9w2xzasp9qm7d0yxcgp4u',
  'h4kn4qdpa2fjkzep6yprkcmmzv9kzqsmj09c8gmmrw4e8yetwvdujq5n9va6kcct5d',
  '9hkucqzysdlghdpua7uvjjkcfj49psxtlqzkp5pdncffdfk2cp3mp76thrl29qhqgz',
  'ufm503pjj96586n5w6edgw3n66j4rxxs707y4zdjuhyt6qqe5weu4',
].join('');

const tests = [
  {
    args: {},
    description: 'A payment request is required',
    error: 'ExpectedPaymentRequestToPayWhenSubscribingToPayment',
  },
  {
    args: {request},
    description: 'LND is required',
    error: 'ExpectedAuthenticatedLndToSubscribeToPayPaymentRequest',
  },
  {
    args: {request},
    description: 'Paying a payment request subscribes to the payment',
    expected: {
      events: [{
        event: 'error',
        data: [503, 'UnexpectedPaymentError', {err: 'err'}],
      }],
    },
    stream: [['error', 'err']],
  },
];

tests.forEach(({args, description, error, expected, ...scenario}) => {
  return test(description, async () => {
    if (!!error) {
      throws(() => subscribeToPayViaRequest(args), new Error(error), 'Error');

      return;
    }

    const got = await subscriptionEvents({
      ...scenario,
      events: ['confirmed', 'error', 'failed', 'paying', 'routing_failure'],
      subscribe: stream => subscribeToPayViaRequest({
        ...args,
        lnd: makeLnd({stream}),
      }),
    });

    deepStrictEqual(got, {cancels: [], ...expected}, 'Got expected events');

    return;
  });
});
