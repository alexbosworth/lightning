const {decryptPaymentOnion} = require('bolt04');

const mismatchError = 'ExpectedSharedSecretMatchingOnionToDecryptPaymentOnion';

/** Determine if the erring hop of a series of onion shared secrets is final

  Each shared secret decrypts its layer of the onion, from the hop receiving
  the onion to the erring hop, which is the hop of the last shared secret

  {
    hash: <Payment Hash Hex String>
    onion: <First Hop Received Onion Packet Hex String>
    secrets: [<Hop Onion Shared Secret Hex String>]
  }

  @throws
  <Error>

  @returns
  {
    is_final: <Erring Hop Is Final Hop Bool>
    payload: <Erring Hop Payload TLV Stream Hex String>
  }
*/
module.exports = ({hash, onion, secrets}) => {
  // An onion that cannot be decrypted has no known erring hop
  const undecodableErrors = [
    'ExpectedDecodableHopPayloadToDecryptPaymentOnion',
    'ExpectedValidEphemeralPublicKeyInOnionToDecryptPaymentOnion',
    'UnsupportedOnionVersionToDecryptPaymentOnion',
  ];

  const layers = {received: onion};

  secrets.forEach(secret => {
    // A final hop has no onion to forward on to a further hop
    if (!layers.received) {
      throw new Error('UnexpectedSecretAfterFinalHopToFindErringHop');
    }

    try {
      const layer = decryptPaymentOnion({
        onion: layers.received,
        payment_hash: hash,
        shared_secret: secret,
      });

      layers.payload = layer.payload;
      layers.received = layer.onion;
    } catch (err) {
      if (err.message === mismatchError) {
        throw new Error('ExpectedSecretMatchingOnionToFindErringHop');
      }

      if (undecodableErrors.includes(err.message)) {
        throw new Error('ExpectedDecodableOnionToFindErringHop');
      }

      throw err;
    }
  });

  // The erring hop is final when its layer has no onion for a further hop
  return {is_final: !layers.received, payload: layers.payload};
};
