const {deepStrictEqual} = require('node:assert').strict;
const {rejects} = require('node:assert').strict;
const test = require('node:test');

const {getInfoResponse} = require('./../fixtures');
const {getRouteConfidence} = require('./../../../');

const from = Buffer.alloc(33, 1).toString('hex');
const keys = [2, 3, 4].map(n => Buffer.alloc(33, n).toString('hex'));
const self = `02${'00'.repeat(32)}`;
const unimplemented = {details: 'unknown service routerrpc.Router'};
const unimplementedMethod = {
  code: 12,
  details: 'method QueryProbability not implemented',
};

const makeLnd = ({err, probabilities}) => {
  const requests = [];

  return {
    requests,
    default: {
      getInfo: ({}, cbk) => cbk(null, getInfoResponse),
    },
    router: {
      queryProbability: (args, cbk) => {
        requests.push({
          amt_msat: args.amt_msat,
          from_node: args.from_node.toString('hex'),
          to_node: args.to_node.toString('hex'),
        });

        if (!!err) {
          return cbk(err);
        }

        const probability = probabilities[requests.length - 1];

        return cbk(null, {probability, history: {}});
      },
    },
    wallet: {
      deriveKey: ({}, cbk) => cbk('err'),
    },
  };
};

const tests = [
  {
    args: {},
    description: 'Hops are required',
    error: [400, 'ExpectedArrayOfHopsToCalculateRoutingOdds'],
  },
  {
    args: {hops: [{}]},
    description: 'Valid hops are required',
    error: [400, 'ExpectedHopsWithEdges'],
  },
  {
    args: {from, hops: []},
    description: 'An LND object is required',
    error: [400, 'ExpectedAuthenticatedLndToGetRouteConfidence'],
  },
  {
    args: {
      hops: [{forward_mtokens: '1000', public_key: keys[0]}],
      lnd: {
        ...makeLnd({probabilities: [1]}),
        default: {getInfo: ({}, cbk) => cbk('err')},
      },
    },
    description: 'Errors getting the identity are passed back',
    error: [503, 'GetWalletInfoErr', {err: 'err'}],
  },
  {
    args: {
      from,
      hops: [{forward_mtokens: '1000', public_key: keys[0]}],
      lnd: makeLnd({err: 'err'}),
    },
    description: 'Errors querying the probability are passed back',
    error: [503, 'UnexpectedErrorFromQueryProbability', {err: 'err'}],
  },
  {
    args: {
      from,
      hops: [{forward_mtokens: '1000', public_key: keys[0]}],
      lnd: makeLnd({probabilities: []}),
    },
    description: 'A probability is expected when querying the probability',
    error: [503, 'ExpectedProbabilityInQueryProbabilityResult'],
  },
  {
    args: {
      from,
      hops: [{forward_mtokens: '1000', public_key: keys[0]}],
      lnd: makeLnd({probabilities: [NaN]}),
    },
    description: 'A valid probability is expected when querying probability',
    error: [503, 'ExpectedProbabilityInQueryProbabilityResult'],
  },
  {
    args: {from, hops: [], lnd: makeLnd({probabilities: []})},
    description: 'An empty route has full confidence',
    expected: {confidence: 1e6},
    requests: [],
  },
  {
    args: {
      from,
      hops: [{forward_mtokens: '1000', public_key: keys[0]}],
      lnd: makeLnd({probabilities: [0.5]}),
    },
    description: 'Get route confidence from a specified node',
    expected: {confidence: 500000},
    requests: [{amt_msat: '1000', from_node: from, to_node: keys[0]}],
  },
  {
    args: {
      hops: [{forward_mtokens: '1000', public_key: keys[0]}],
      lnd: makeLnd({probabilities: [0.25]}),
    },
    description: 'Get route confidence from self',
    expected: {confidence: 250000},
    requests: [{amt_msat: '1000', from_node: self, to_node: keys[0]}],
  },
  {
    args: {
      from,
      hops: [
        {forward_mtokens: '3000', public_key: keys[0]},
        {forward_mtokens: '2000', public_key: keys[1]},
        {forward_mtokens: '1000', public_key: keys[2]},
      ],
      lnd: makeLnd({probabilities: [0.75, 0.5, 0.25]}),
    },
    description: 'Route confidence combines the confidence of each hop',
    expected: {confidence: 93750},
    requests: [
      {amt_msat: '3000', from_node: from, to_node: keys[0]},
      {amt_msat: '2000', from_node: keys[0], to_node: keys[1]},
      {amt_msat: '1000', from_node: keys[1], to_node: keys[2]},
    ],
  },
  {
    args: {
      from,
      hops: [
        {forward_mtokens: '2000', public_key: keys[0]},
        {forward_mtokens: '1000', public_key: keys[1]},
      ],
      lnd: makeLnd({probabilities: [1, 0]}),
    },
    description: 'A hop that cannot forward means no route confidence',
    expected: {confidence: 0},
  },
  {
    args: {
      from,
      hops: [
        {forward_mtokens: '3000', public_key: keys[0]},
        {forward_mtokens: '2000', public_key: keys[1]},
        {forward_mtokens: '1000', public_key: keys[2]},
      ],
      lnd: makeLnd({probabilities: [0.001, 0.0006, 0.6]}),
    },
    description: 'Route confidence is rounded once after combining all hops',
    expected: {confidence: 0},
  },
  {
    args: {
      from,
      hops: [{forward_mtokens: '1000', public_key: keys[0]}],
      lnd: makeLnd({err: unimplemented}),
    },
    description: 'Default odds are used when probability is not implemented',
    expected: {confidence: 950000},
  },
  {
    args: {
      from,
      hops: [{forward_mtokens: '1000', public_key: keys[0]}],
      lnd: makeLnd({err: unimplementedMethod}),
    },
    description: 'Default odds are used when the method is not implemented',
    expected: {confidence: 950000},
  },
  {
    args: {
      from,
      hops: [
        {forward_mtokens: '3000', public_key: keys[0]},
        {forward_mtokens: '2000', public_key: keys[1]},
        {forward_mtokens: '1000', public_key: keys[2]},
      ],
      lnd: makeLnd({err: unimplemented}),
    },
    description: 'Default odds are combined for each hop of the route',
    expected: {confidence: 857375},
  },
];

tests.forEach(({args, description, error, expected, requests}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(getRouteConfidence(args), error, 'Got expected error');
    } else {
      const got = await getRouteConfidence(args);

      deepStrictEqual(got, expected, 'Got expected result');
    }

    if (!!requests) {
      deepStrictEqual(args.lnd.requests, requests, 'Got expected requests');
    }

    return;
  });
});
