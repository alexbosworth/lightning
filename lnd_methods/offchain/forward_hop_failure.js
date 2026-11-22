const failureErrors = require('./hop_failure_errors');
const {hopFailure} = require('./../../lnd_requests');

const unexpectedError = 'UnexpectedErrorCreatingHopFailure';

/** Make a hop failure to reject a forward with, mapping errors to rejections

  {
    hash: <Payment Hash Hex String>
    [height]: <Final Hop Current Block Height Number>
    onion: <Hex Serialized Next-Hop Onion Packet To Forward String>
    [reason]: <Failure Reason String>
    secrets: [<Hop Onion Shared Secret Hex String>]
  }

  @throws
  [<Error Code Number>, <Error Message String>, <Error Details Object>]

  @returns
  {
    failure_message: <Encrypted Failure Packet Buffer Object>
    reason: <Failure Reason String>
  }
*/
module.exports = ({hash, height, onion, reason, secrets}) => {
  try {
    return hopFailure({hash, height, onion, reason, secrets});
  } catch (err) {
    // Exit early when the error is not a known hop failure error
    if (!failureErrors[err.message]) {
      throw [503, unexpectedError, {err}];
    }

    throw [...failureErrors[err.message]];
  }
};
