const isMessage = n => typeof n === 'string' && !!n;
const listenerFailure = 'UnexpectedSubscriptionListenerError';

/** Derive the message to report for a value that a listener threw

  {
    [thrown]: <Thrown Value Object>
  }

  @returns
  {
    message: <Listener Failure Message String>
  }
*/
module.exports = ({thrown}) => {
  // Exit early when there is no thrown value to read a message from
  if (!thrown) {
    return {message: listenerFailure};
  }

  // Reading the message can throw, such as from a getter or a proxy
  try {
    const {message} = thrown;

    return {message: isMessage(message) ? message : listenerFailure};
  } catch (err) {
    return {message: listenerFailure};
  }
};
