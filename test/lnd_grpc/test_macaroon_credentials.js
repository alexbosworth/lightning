const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');

const macaroonCredentials = require('./../../lnd_grpc/macaroon_credentials');

const callOptions = {method_name: 'method', service_url: 'https://localhost'};

const tests = [
  {
    args: {macaroon: Buffer.from('00ff', 'hex')},
    description: 'A macaroon is sent as hex in the call metadata',
    expected: {macaroon: '00ff'},
  },
];

tests.forEach(({args, description, expected}) => {
  return test(description, async () => {
    const {credentials} = macaroonCredentials(args);

    const metadata = await credentials.generateMetadata(callOptions);

    deepStrictEqual(metadata.getMap(), expected, 'Got macaroon metadata');

    return;
  });
});
