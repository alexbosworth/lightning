const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');
const {throws} = require('node:assert').strict;

const {subscribeToPayViaDetails} = require('./../../../');
const {subscriptionEvents} = require('./../macros');

const destination = Buffer.alloc(33, 2).toString('hex');
const makeLnd = ({stream}) => ({router: {sendPaymentV2: () => stream}});

const tests = [
  {
    args: {},
    description: 'A destination is required',
    error: 'ExpectedDestinationWhenPayingViaDetails',
  },
  {
    args: {destination, tokens: 1},
    description: 'LND is required',
    error: 'ExpectedAuthenticatedLndToSubscribeToPayViaDetails',
  },
  {
    args: {destination, lnd: makeLnd({})},
    description: 'An amount to pay is required',
    error: 'ExpectedTokenAmountToPayInPaymentDetails',
  },
  {
    args: {destination, tokens: 1},
    description: 'Paying payment details subscribes to the payment',
    expected: {
      events: [{
        event: 'error',
        data: [503, 'UnexpectedPaymentError', {err: 'err'}],
      }],
    },
    stream: [['error', 'err']],
  },
  {
    args: {destination, mtokens: '1000'},
    description: 'An amount to pay can be given in millitokens',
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
      throws(() => subscribeToPayViaDetails(args), new Error(error), 'Error');

      return;
    }

    const got = await subscriptionEvents({
      ...scenario,
      events: ['confirmed', 'error', 'failed', 'paying', 'routing_failure'],
      subscribe: stream => subscribeToPayViaDetails({
        ...args,
        lnd: makeLnd({stream}),
      }),
    });

    deepStrictEqual(got, {cancels: [], ...expected}, 'Got expected events');

    return;
  });
});
