const grpc = require('@grpc/grpc-js');
const {loadSync} = require('@grpc/proto-loader');

const grpcOptions = require('./grpc_options');

const loadedProtos = new Map();

/** Get an api for a proto file

  {
    [is_cached]: <Reuse Proto File Parsed Once Per Path Bool>
    path: <Proto File Path String>
    service: <Service Name String>
    type: <RPC Type String>
  }

  @returns
  <API Object>
*/
module.exports = args => {
  const {credentials, params, path, service, socket, type} = args;

  // Exit early when the proto file at this path was already loaded
  if (!!args.is_cached && loadedProtos.has(path)) {
    const rpc = loadedProtos.get(path);

    return new rpc[type][service](socket, credentials, params);
  }

  const rpc = grpc.loadPackageDefinition(loadSync(path, grpcOptions));

  // A proto file is only cached when it cannot change, like bundled files
  if (!!args.is_cached) {
    loadedProtos.set(path, rpc);
  }

  return new rpc[type][service](socket, credentials, params);
};
