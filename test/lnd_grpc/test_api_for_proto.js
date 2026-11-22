const {deepStrictEqual} = require('node:assert').strict;
const {join} = require('path');
const test = require('node:test');

const grpc = require('@grpc/grpc-js');

const apiForProto = require('./../../lnd_grpc/api_for_proto');

const credentials = grpc.credentials.createInsecure();
const protos = join(__dirname, '../../grpc/protos');
const socket = '127.0.0.1:10009';
const verrpc = join(protos, 'verrpc.proto');

const tests = [
  {
    args: {is_cached: true, paths: [verrpc, verrpc]},
    description: 'A cached proto file is loaded once and reused for every api',
    expected: {is_api_shared: false, is_service_shared: true},
  },
  {
    args: {is_cached: true, paths: [verrpc, `${protos}/./verrpc.proto`]},
    description: 'A different path to the same file is loaded separately',
    expected: {is_api_shared: false, is_service_shared: false},
  },
  {
    args: {paths: [verrpc, verrpc]},
    description: 'A proto file that is not cached is loaded for every api',
    expected: {is_api_shared: false, is_service_shared: false},
  },
];

tests.forEach(({args, description, expected}) => {
  return test(description, (t, end) => {
    const [first, second] = args.paths.map(path => apiForProto({
      credentials,
      path,
      socket,
      is_cached: args.is_cached,
      params: {},
      service: 'Versioner',
      type: 'verrpc',
    }));

    [first, second].forEach(api => api.close());

    deepStrictEqual({
      is_api_shared: first === second,
      is_service_shared: first.constructor === second.constructor,
    },
    expected,
    'Got expected sharing');

    return end();
  });
});
