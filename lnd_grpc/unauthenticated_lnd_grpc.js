const {join} = require('path');

const apiForProto = require('./api_for_proto');
const {defaultSocket} = require('./../grpc');
const grpcSsl = require('./grpc_ssl');
const {grpcSslCipherSuites} = require('./../grpc');
const {keepaliveTimeMs} = require('./../grpc');
const {keepaliveTimeoutMs} = require('./../grpc');
const {packageTypes} = require('./../grpc');
const {protoFiles} = require('./../grpc');
const {protosDir} = require('./../grpc');
const {unauthenticatedServiceTypes} = require('./../grpc');

const {GRPC_SSL_CIPHER_SUITES} = process.env;
const {keys} = Object;
const pathToProto = file => join(__dirname, protosDir, file);

/** Unauthenticated gRPC interface to the Lightning Network Daemon (lnd).

  Make sure to provide a cert when using LND with its default self-signed cert

  {
    [cert]: <Base64 or Hex Serialized LND TLS Cert String>
    [path]: <Path to Proto Files Directory String>
    [socket]: <Host:Port String>
  }

  @throws
  <Error>

  @returns
  {
    lnd: {
      status: <Status LND API Object>
      unlocker: <Unlocker LND API Object>
    }
  }
*/
module.exports = ({cert, path, socket}) => {
  const credentials = grpcSsl({cert}).ssl;
  const lndSocket = socket || defaultSocket;

  if (!!cert && GRPC_SSL_CIPHER_SUITES !== grpcSslCipherSuites) {
    process.env.GRPC_SSL_CIPHER_SUITES = grpcSslCipherSuites;
  }

  const params = {
    'grpc.keepalive_time_ms': keepaliveTimeMs,
    'grpc.keepalive_timeout_ms': keepaliveTimeoutMs,
  };

  // Assemble different services from their proto files
  return {
    lnd: keys(unauthenticatedServiceTypes).reduce((services, type) => {
      const service = unauthenticatedServiceTypes[type];

      const file = protoFiles[service];

      services[type] = apiForProto({
        credentials,
        params,
        service,
        is_cached: !path,
        path: !!path ? join(path, file) : pathToProto(file),
        socket: lndSocket,
        type: packageTypes[service],
      });

      return services;
    },
    {}),
  };
};
