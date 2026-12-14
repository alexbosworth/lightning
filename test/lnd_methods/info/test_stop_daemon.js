const {rejects} = require('node:assert').strict;
const {strictEqual} = require('node:assert').strict;
const test = require('node:test');

const {getInfoResponse} = require('./../fixtures');
const {stopDaemon} = require('./../../../');

const disconnected = {err: {details: 'failed to connect to all addresses'}};

const makeLnd = ({responses}) => {
  const pending = responses.slice();

  return {
    default: {
      getInfo: ({}, cbk) => {
        const {err, res} = pending.length > 1 ? pending.shift() : pending[0];

        return cbk(err, res);
      },
      stopDaemon: ({}, cbk) => cbk(),
    },
  };
};

const stopWithTimers = ({args, mock, expected_polls}) => {
  mock.timers.enable({apis: ['setTimeout']});

  const getInfo = expected_polls === undefined ? undefined :
    mock.method(args.lnd.default, 'getInfo');

  const stopping = stopDaemon(args);

  // Advance each retry without waiting for the exponential backoff
  for (let i = 0; i < 10; i++) {
    mock.timers.runAll();
  }

  return stopping.finally(() => {
    if (!!getInfo) {
      strictEqual(getInfo.mock.callCount(), expected_polls, 'Poll count');
    }
  });
};

const tests = [
  {
    args: {},
    description: 'LND is required to stop daemon',
    error: [400, 'ExpectedLndToStopDaemon'],
  },
  {
    args: {
      lnd: {
        default: {
          stopDaemon: ({}, cbk) => cbk({details: 'Connection dropped'}),
        },
      },
    },
    description: 'A stop that LND does not answer is unconfirmed',
    error: [503, 'UnconfirmedDaemonStop'],
  },
  {
    args: {lnd: {default: {stopDaemon: ({}, cbk) => cbk('err')}}},
    description: 'Unexpected stop daemon errors are passed back',
    error: [503, 'UnexpectedErrorStoppingLightningDaemon', {err: 'err'}],
  },
  {
    args: {lnd: makeLnd({responses: [{err: 'err'}, disconnected]})},
    description: 'LND is stopped after error',
    expected_polls: 2,
  },
  {
    args: {lnd: makeLnd({responses: [disconnected]})},
    description: 'LND is stopped',
    expected_polls: 1,
  },
  {
    args: {lnd: makeLnd({responses: [{res: getInfoResponse}, disconnected]})},
    description: 'Wallet info is polled until LND disconnects',
    expected_polls: 2,
  },
  {
    args: {lnd: makeLnd({responses: [{res: getInfoResponse}]})},
    description: 'A responsive daemon fails after the retry limit',
    error: [503, 'ExpectedDaemonError'],
    expected_polls: 10,
  },
  {
    args: {lnd: makeLnd({responses: [{err: 'err'}]})},
    description: 'Unrelated wallet info errors do not confirm shutdown',
    error: [503, 'ExpectedDaemonShutdown'],
    expected_polls: 10,
  },
];

tests.forEach(({args, description, error, expected_polls}) => {
  return test(description, async ({mock}) => {
    const stopWithRetryTimers = () =>
      stopWithTimers({args, mock, expected_polls});

    if (!!error) {
      await rejects(stopWithRetryTimers, error, 'Got error');
    } else {
      await stopWithRetryTimers();
    }

    return;
  });
});
