const grpc = require('@grpc/grpc-js');

const {createFromMetadataGenerator} = grpc.credentials;
const {Metadata} = grpc;

/** Get gRPC call credentials that send a macaroon with each call

  {
    macaroon: <Macaroon Buffer Object>
  }

  @returns
  {
    credentials: <gRPC Call Credentials Object>
  }
*/
module.exports = ({macaroon}) => {
  const credentials = createFromMetadataGenerator(({}, cbk) => {
    const metadata = new Metadata();

    metadata.add('macaroon', macaroon.toString('hex'));

    return cbk(null, metadata);
  });

  return {credentials};
};
