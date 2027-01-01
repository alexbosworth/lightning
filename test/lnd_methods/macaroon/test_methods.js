const {deepStrictEqual} = require('node:assert').strict;
const {join} = require('node:path');
const test = require('node:test');

const {loadSync} = require('@grpc/proto-loader');

const methods = require('./../../../lnd_methods/macaroon/methods');
const {packageTypes} = require('./../../../grpc');
const {protoFiles} = require('./../../../grpc');
const {serviceTypes} = require('./../../../grpc');
const urisFor = require('./../../../lnd_methods/macaroon/uris_for_method');

const names = Object.keys(methods);
const protosDir = join(__dirname, './../../../grpc/protos');

// The URIs of every RPC in the LND protos
const uris = Object.keys(protoFiles).flatMap(service => {
  const definitions = loadSync(join(protosDir, protoFiles[service]));

  const rpcs = definitions[`${packageTypes[service]}.${service}`];

  return Object.values(rpcs).map(({path}) => path);
});

const tests = [
  {
    description: 'Every method type is a known service type',
    expected: [],
    unexpected: names.filter(name => {
      return !!methods[name].type && !serviceTypes[methods[name].type];
    }),
  },
  {
    description: 'Every method dependency is a known method',
    expected: [],
    unexpected: names.filter(name => {
      return (methods[name].depends_on || []).some(dep => !methods[dep]);
    }),
  },
  {
    description: 'Every method URI is an RPC in the LND protos',
    expected: [],
    unexpected: names
      .flatMap(method => urisFor({method}).uris)
      .filter(uri => !uris.includes(uri)),
  },
];

tests.forEach(({description, expected, unexpected}) => {
  return test(description, () => {
    deepStrictEqual(unexpected, expected, 'Got no unexpected methods');

    return;
  });
});
