const grpc = require('@grpc/grpc-js');

const decodeSerialized = require('./decode_serialized');
const grpcSsl = require('./grpc_ssl');
const macaroonCredentials = require('./macaroon_credentials');

const {combineChannelCredentials} = grpc.credentials;

/** Credentials for gRPC

  {
    [cert]: <Base64 or Hex Serialized LND TLS Cert>
    [macaroon]: <Base64 or Hex Serialized Macaroon String>
  }

  @returns
  {
    credentials: <gRPC Credentials Object>
  }
*/
module.exports = ({cert, macaroon}) => {
  if (!macaroon) {
    return {credentials: grpcSsl({cert}).ssl};
  }

  const {decoded} = decodeSerialized({serialized: macaroon});

  const {credentials} = macaroonCredentials({macaroon: decoded});
  const {ssl} = grpcSsl({cert});

  return {credentials: combineChannelCredentials(ssl, credentials)};
};
