const {chanFormat} = require('bolt07');

const asChannel = n => chanFormat({id: n.subarray(1).toString('hex')}).channel;
const asEdge = n => `${asChannel(n)}x${n[0]}`;
const bufferAsHex = buffer => buffer.toString('hex');
const {isArray} = Array;
const {isBuffer} = Buffer;
const isEdge = n => n.length === 9 && [0, 1].includes(n[0]);
const isIntroduction = n => isBuffer(n) && (isEdge(n) || isNodeKey(n));
const isNodeKey = n => n.length === 33 && [2, 3].includes(n[0]);

/** Derive blinded path details from an RPC blinded path

  {
    blinded_hops: [{
      blinded_node: <Blinded Node Public Key Buffer Object>
      encrypted_data: <Encrypted Data Buffer Object>
    }]
    blinding_point: <Path Key Buffer Object>
    introduction_node: <Node Public Key or Edge Reference Buffer Object>
  }

  @throws
  <Error>

  @returns
  {
    hops: [{
      encrypted_data: <Encrypted Recipient Data Hex String>
      relay_key: <Blinded Relaying Node Public Key Hex String>
    }]
    [introduction_edge]: <Introduction Node Edge Format Channel Id String>
    [introduction_node]: <Introduction Node Public Key Hex String>
    key: <First Hop Path Key Public Key Hex String>
  }
*/
module.exports = args => {
  if (!args) {
    throw new Error('ExpectedRpcBlindedPathToDerivePath');
  }

  if (!isArray(args.blinded_hops)) {
    throw new Error('ExpectedBlindedHopsArrayToDerivePath');
  }

  if (!args.blinded_hops.every(n => !!n && isBuffer(n.blinded_node))) {
    throw new Error('ExpectedBlindedNodeInBlindedHopsToDerivePath');
  }

  if (!args.blinded_hops.every(n => isBuffer(n.encrypted_data))) {
    throw new Error('ExpectedEncryptedDataInBlindedHopsToDerivePath');
  }

  if (!isBuffer(args.blinding_point)) {
    throw new Error('ExpectedBlindingPointToDerivePath');
  }

  if (!isIntroduction(args.introduction_node)) {
    throw new Error('ExpectedIntroductionNodeKeyOrEdgeToDerivePath');
  }

  // An introduction is a node public key or an edge to the node: a channel id
  // with the direction, 0 for the lesser channel node key, 1 for the greater
  const intro = args.introduction_node;

  return {
    hops: args.blinded_hops.map(hop => ({
      encrypted_data: bufferAsHex(hop.encrypted_data),
      relay_key: bufferAsHex(hop.blinded_node),
    })),
    introduction_edge: !isEdge(intro) ? undefined : asEdge(intro),
    introduction_node: !isNodeKey(intro) ? undefined : bufferAsHex(intro),
    key: bufferAsHex(args.blinding_point),
  };
};
