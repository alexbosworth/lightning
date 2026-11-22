const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');
const {throws} = require('node:assert').strict;

const method = require('./../../lnd_requests/hop_payload_mtokens');
const {paymentOnion} = require('./../lnd_methods/fixtures');

const [finalPayload] = paymentOnion.payloads.slice().reverse();

const tests = [
  {
    args: {payload: '0202'},
    description: 'A hop payload is a stream of TLV records',
    error: 'ExpectedAdditionalValueBytesInTlvRecord',
  },
  {
    args: {payload: '040203e8'},
    description: 'A hop payload has an amount record',
    error: 'ExpectedAmountRecordToGetHopPayloadMtokens',
  },
  {
    args: {payload: '0209010000000000000000'},
    description: 'A hop payload amount fits in a u64',
    error: 'ExpectedAmountInRangeToGetHopPayloadMtokens',
  },
  {
    args: {payload: '0200'},
    description: 'An amount with no bytes is zero millitokens',
    expected: {mtokens: '0'},
  },
  {
    args: {payload: '0208ffffffffffffffff'},
    description: 'The highest amount is the highest u64',
    expected: {mtokens: '18446744073709551615'},
  },
  {
    args: {payload: finalPayload},
    description: 'The amount of a final hop payload is returned',
    expected: {mtokens: '10000'},
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, (t, end) => {
    if (!!error) {
      throws(() => method(args), new Error(error), 'Got error');

      return end();
    }

    deepStrictEqual(method(args), expected, 'Got hop payload millitokens');

    return end();
  });
});
