const {strictEqual} = require('node:assert').strict;
const test = require('node:test');

const {isAmountLimit} = require('./../../bolt00');

const tests = [
  {
    args: undefined,
    description: 'There does not have to be a limit',
    expected: true,
  },
  {
    args: '1000',
    description: 'An amount can be a limit',
    expected: true,
  },
  {
    args: '18446744073709551615',
    description: 'The largest uint64 can be used to mean there is no limit',
    expected: true,
  },
  {
    args: '18446744073709551616',
    description: 'A string of a number that is over a uint64 is not a limit',
    expected: false,
  },
  {
    args: '1000.5000',
    description: 'A string of a number that has a fraction is not a limit',
    expected: false,
  },
];

tests.forEach(({args, description, expected}) => {
  return test(description, () => {
    strictEqual(isAmountLimit(args), expected, 'Got expected result');

    return;
  });
});
