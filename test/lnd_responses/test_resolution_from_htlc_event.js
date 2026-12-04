const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');
const {throws} = require('node:assert').strict;

const {resolutionFromHtlcEvent} = require('./../../lnd_responses');

const makeArgs = overrides => {
  return {
    event_type: 'UNKNOWN',
    final_htlc_event: {offchain: true, settled: true},
    incoming_channel_id: '1',
    incoming_htlc_id: '0',
    outgoing_channel_id: '0',
    outgoing_htlc_id: '0',
    timestamp_ns: '100000000',
    ...overrides,
  };
};

const makeExpected = overrides => {
  return {
    at: '1970-01-01T00:00:00.100Z',
    in_channel: '0x0x1',
    in_payment: 0,
    is_onchain: false,
    is_settled: true,
    ...overrides,
  };
};

const tests = [
  {
    args: makeArgs({final_htlc_event: undefined}),
    description: 'A final HTLC event is expected',
    error: 'ExpectedFinalHtlcEventToDeriveResolution',
  },
  {
    args: makeArgs({final_htlc_event: {settled: true}}),
    description: 'The off chain status of the final HTLC is expected',
    error: 'ExpectedFinalHtlcOffchainStatusToDeriveResolution',
  },
  {
    args: makeArgs({final_htlc_event: {offchain: true}}),
    description: 'The settled status of the final HTLC is expected',
    error: 'ExpectedFinalHtlcSettledStatusToDeriveResolution',
  },
  {
    args: makeArgs({incoming_channel_id: undefined}),
    description: 'An incoming channel id is expected',
    error: 'ExpectedIncomingChannelIdToDeriveResolution',
  },
  {
    args: makeArgs({incoming_htlc_id: undefined}),
    description: 'An incoming HTLC id is expected',
    error: 'ExpectedIncomingHtlcIdToDeriveResolution',
  },
  {
    args: makeArgs({timestamp_ns: undefined}),
    description: 'An event timestamp is expected',
    error: 'ExpectedHtlcTimestampToDeriveResolution',
  },
  {
    args: makeArgs({}),
    description: 'An HTLC settled off chain is mapped to a resolution',
    expected: makeExpected({}),
  },
  {
    args: makeArgs({final_htlc_event: {offchain: true, settled: false}}),
    description: 'An HTLC failed off chain is mapped to a resolution',
    expected: makeExpected({is_settled: false}),
  },
  {
    args: makeArgs({
      final_htlc_event: {offchain: false, settled: true},
      incoming_channel_id: '109951162843136',
      incoming_htlc_id: '12',
    }),
    description: 'An HTLC settled on chain is mapped to a resolution',
    expected: makeExpected({
      in_channel: '100x1x0',
      in_payment: 12,
      is_onchain: true,
    }),
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, (t, end) => {
    if (!!error) {
      throws(() => resolutionFromHtlcEvent(args), new Error(error), 'Got err');

      return end();
    }

    deepStrictEqual(resolutionFromHtlcEvent(args), expected, 'Got resolution');

    return end();
  });
});
