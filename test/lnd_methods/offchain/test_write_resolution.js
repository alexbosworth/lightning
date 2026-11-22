const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');

const method = require('./../../../lnd_methods/offchain/write_resolution');

const message = {action: 'RESUME'};

const tests = [
  {
    args: {message},
    description: 'A resolution that is not sent is an error',
    error: [503, 'UnexpectedErrorWritingForwardResolution', {err: 'err'}],
    expected: {writes: [message]},
    write_error: 'err',
  },
  {
    args: {message},
    description: 'A resolution is written once it is sent',
    expected: {writes: [message]},
  },
];

tests.forEach(({args, description, error, expected, ...scenario}) => {
  return test(description, async () => {
    const writes = [];

    // The write is sent after the call returns, or fails in a failing case
    const subscription = {
      write: (write, cbk) => {
        writes.push(write);

        return setImmediate(() => cbk(scenario.write_error));
      },
    };

    const got = await method({...args, subscription}).then(
      () => ({writes, error: undefined}),
      err => ({writes, error: err})
    );

    deepStrictEqual(got, {error, ...expected}, 'Got');

    return;
  });
});
