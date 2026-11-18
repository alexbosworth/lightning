const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');
const {throws} = require('node:assert').strict;

const {subscribeToBlocks} = require('./../../../lnd_methods');
const {subscriptionEvents} = require('./../macros');

const hashBytes = Array.from({length: 32}, (_, index) => index);
const id = Buffer.from(hashBytes.toReversed()).toString('hex');
const listenerFailure = {data: [503, 'ListenerFailure'], event: 'error'};
const makeData = overrides => {
  const data = {hash: Buffer.from(hashBytes), height: 1};

  Object.keys(overrides).forEach(k => data[k] = overrides[k]);

  return data;
};
const makeFailure = message => ({data: [503, message], event: 'error'});
const relayed = {data: {id, height: 1}, event: 'block'};
const repeated = makeData({});

const tests = [
  {
    args: {},
    description: 'LND is required to subscribe to blocks',
    error: 'ExpectedLndToSubscribeToBlocks',
  },
  {
    args: {},
    description: 'Removing the last block listener cancels the stream',
    expected: {cancels: ['cancel'], events: []},
    removing: ['error', 'block'],
    stream: [],
  },
  {
    args: {},
    description: 'Errors are returned and stop relaying from the stream',
    expected: {
      cancels: ['cancel'],
      events: [
        {
          data: [503, 'UnexpectedErrInBlocksSubscription', {err: 'err'}],
          event: 'error',
        },
      ],
    },
    stream: [['error', 'err'], ['data', makeData({})]],
  },
  {
    args: {},
    description: 'Stream errors are ignored without an error listener',
    expected: {cancels: ['cancel'], events: []},
    listening: ['block'],
    stream: [['error', 'err']],
  },
  {
    args: {},
    description: 'Block data is expected',
    expected: {
      cancels: ['cancel'],
      events: [makeFailure('ExpectedBlockHashInAnnouncement')],
    },
    stream: [['data', makeData({hash: undefined})]],
  },
  {
    args: {},
    description: 'Block hash is expected',
    expected: {
      cancels: ['cancel'],
      events: [makeFailure('UnexpectedBlockEventHashLength')],
    },
    stream: [['data', makeData({hash: Buffer.alloc(1)})]],
  },
  {
    args: {},
    description: 'Height is expected',
    expected: {
      cancels: ['cancel'],
      events: [makeFailure('ExpectedHeightInBlockEvent')],
    },
    stream: [['data', makeData({height: undefined})]],
  },
  {
    args: {},
    description: 'Block data emitted',
    expected: {events: [relayed]},
  },
  {
    args: {},
    description: 'A block hash is not reversed in place',
    expected: {events: [relayed, relayed]},
    // The same announcement is read twice, its hash has to stay as it was
    stream: [['data', repeated], ['data', repeated]],
  },
  {
    args: {},
    description: 'A throwing listener is reported without ending the stream',
    expected: {events: [relayed, listenerFailure, relayed, listenerFailure]},
    stream: [['data', makeData({})], ['data', makeData({})]],
    throwing: ['block'],
  },
];

tests.forEach(({args, description, error, expected, ...scenario}) => {
  return test(description, async () => {
    if (!!error) {
      throws(() => subscribeToBlocks(args), new Error(error), 'Got error');

      return;
    }

    const got = await subscriptionEvents({
      ...scenario,
      events: ['block', 'error'],
      stream: scenario.stream || [['data', makeData({})]],
      subscribe: stream => {
        args.lnd = {chain: {registerBlockEpochNtfn: ({}) => stream}};

        return subscribeToBlocks(args);
      },
    });

    deepStrictEqual(got, {cancels: [], ...expected}, 'Got expected events');

    return;
  });
});
