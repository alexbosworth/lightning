const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');
const {throws} = require('node:assert').strict;

const {subscribeToPeers} = require('./../../../lnd_methods');
const {subscriptionEvents} = require('./../macros');

const cancelled = {details: 'Cancelled on client'};
const events = ['connected', 'disconnected', 'end', 'error', 'status'];
const publicKey = Buffer.alloc(33, 3).toString('hex');

const makeLnd = ({stream}) => ({default: {subscribePeerEvents: () => stream}});

const makePeer = overrides => {
  return {pub_key: publicKey, type: 'PEER_ONLINE', ...overrides};
};

const tests = [
  {
    args: {},
    description: 'LND is required',
    error: 'ExpectedAuthenticatedLndToSubscribeToPeers',
  },
  {
    description: 'Stream errors are emitted',
    expected: {events: [{event: 'error', data: 'err'}]},
    stream: [['error', 'err']],
  },
  {
    description: 'A cancelled stream stops passing peer events',
    expected: {events: [{event: 'error', data: cancelled}]},
    stream: [['error', cancelled], ['data', makePeer({})]],
  },
  {
    description: 'Errors are not emitted when there is no error listener',
    expected: {events: []},
    listening: ['connected'],
    stream: [['error', 'err']],
  },
  {
    description: 'A peer is expected',
    expected: {
      events: [{
        event: 'error',
        data: new Error('ExpectedPeerInPeerEventData'),
      }],
    },
    stream: [['data', null]],
  },
  {
    description: 'A public key is expected',
    expected: {
      events: [{
        event: 'error',
        data: new Error('ExpectedPeerPublicKeyInPeerEventData'),
      }],
    },
    stream: [['data', makePeer({pub_key: undefined})]],
  },
  {
    description: 'A connected peer is emitted',
    expected: {events: [{event: 'connected', data: {public_key: publicKey}}]},
    stream: [['data', makePeer({})]],
  },
  {
    description: 'A disconnected peer is emitted',
    expected: {
      events: [{event: 'disconnected', data: {public_key: publicKey}}],
    },
    stream: [['data', makePeer({type: 'PEER_OFFLINE'})]],
  },
  {
    description: 'An unknown peer event type is ignored',
    expected: {events: []},
    stream: [['data', makePeer({type: 'UNKNOWN_TYPE'})]],
  },
  {
    description: 'Stream status and end are passed through',
    expected: {
      events: [{event: 'status', data: {code: 0}}, {event: 'end', data: {}}],
    },
    stream: [['status', {code: 0}], ['end']],
  },
  {
    description: 'Removing all listeners cancels the stream',
    expected: {cancels: ['cancel'], events: []},
    removing: ['connected', 'disconnected', 'error'],
    stream: [],
  },
];

tests.forEach(({args, description, error, expected, ...scenario}) => {
  return test(description, async () => {
    if (!!error) {
      throws(() => subscribeToPeers(args), new Error(error), 'Got error');

      return;
    }

    const got = await subscriptionEvents({
      ...scenario,
      events,
      subscribe: stream => subscribeToPeers({lnd: makeLnd({stream})}),
    });

    deepStrictEqual(got, {cancels: [], ...expected}, 'Got expected events');

    return;
  });
});
