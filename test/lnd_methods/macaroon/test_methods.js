const {deepStrictEqual} = require('node:assert').strict;
const test = require('node:test');

const methods = require('./../../../lnd_methods/macaroon/methods');
const {serviceTypes} = require('./../../../grpc');

const names = Object.keys(methods);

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
];

tests.forEach(({description, expected, unexpected}) => {
  return test(description, () => {
    deepStrictEqual(unexpected, expected, 'Got no unexpected methods');

    return;
  });
});
