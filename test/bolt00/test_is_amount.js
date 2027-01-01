const {strictEqual} = require('node:assert').strict;
const test = require('node:test');

const {isAmount} = require('./../../bolt00');

const tests = [
  {
    args: undefined,
    description: 'There does not have to be an amount',
    expected: true,
  },
  {
    args: '',
    description: 'An empty string is no amount',
    expected: true,
  },
  {
    args: 1.5,
    description: 'A number is an amount, a fraction gets rounded down',
    expected: true,
  },
  {
    args: NaN,
    description: 'Not a number is not an amount',
    expected: false,
  },
  {
    args: 0,
    description: 'Zero is an amount',
    expected: true,
  },
  {
    args: -1,
    description: 'A negative number is not an amount',
    expected: false,
  },
  {
    args: Infinity,
    description: 'A number can be infinite, to not have a limit',
    expected: true,
  },
  {
    args: '0',
    description: 'A string of zero is an amount',
    expected: true,
  },
  {
    args: '9223372036854775807',
    description: 'A string of the largest int64 is an amount',
    expected: true,
  },
  {
    args: '9223372036854775808',
    description: 'A string of a number that is over an int64 is not an amount',
    expected: false,
  },
  {
    args: '1000.5000',
    description: 'A string of a number that has a fraction is not an amount',
    expected: false,
  },
  {
    args: '-1',
    description: 'A string of a negative number is not an amount',
    expected: false,
  },
  {
    args: 'amount',
    description: 'A string that is not a number is not an amount',
    expected: false,
  },
];

tests.forEach(({args, description, expected}) => {
  return test(description, () => {
    strictEqual(isAmount(args), expected, 'Got expected result');

    return;
  });
});
