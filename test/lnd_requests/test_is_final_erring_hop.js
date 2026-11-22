const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');
const {throws} = require('node:assert').strict;

const isFinalErringHop = require('./../../lnd_requests/is_final_erring_hop');
const {paymentOnion} = require('./../lnd_methods/fixtures');

const {hash, onion, payloads, secrets} = paymentOnion;

const finalOnion = paymentOnion.final_onion;
const [finalPayload] = payloads.slice().reverse();
const [finalSecret] = secrets.slice().reverse();
const [, secondPayload] = payloads;

const tests = [
  {
    args: {hash, onion: finalOnion, secrets: [hash]},
    description: 'A shared secret must match its onion layer',
    error: 'ExpectedSecretMatchingOnionToFindErringHop',
  },
  {
    args: {hash, onion, secrets: secrets.concat(finalSecret)},
    description: 'A shared secret cannot follow the final hop',
    error: 'UnexpectedSecretAfterFinalHopToFindErringHop',
  },
  {
    args: {hash, onion: `01${finalOnion.slice(2)}`, secrets: [finalSecret]},
    description: 'An onion with an unknown version cannot be decrypted',
    error: 'ExpectedDecodableOnionToFindErringHop',
  },
  {
    args: {hash, onion: '00', secrets: [finalSecret]},
    description: 'An onion that is not an onion is an error',
    error: 'ExpectedPaymentOnionPacketSizeToDecryptPaymentOnion',
  },
  {
    args: {hash, onion: finalOnion, secrets: [finalSecret]},
    description: 'The final hop is the final erring hop',
    expected: {is_final: true, payload: finalPayload},
  },
  {
    args: {hash, onion, secrets},
    description: 'The final hop is reached through every hop',
    expected: {is_final: true, payload: finalPayload},
  },
  {
    args: {hash, onion, secrets: secrets.slice(0, 2)},
    description: 'A hop before the final hop is not final',
    expected: {is_final: false, payload: secondPayload},
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, (t, end) => {
    if (!!error) {
      throws(() => isFinalErringHop(args), new Error(error), 'Got error');

      return end();
    }

    deepStrictEqual(isFinalErringHop(args), expected, 'Got finality');

    return end();
  });
});
