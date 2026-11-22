/** Write a forward resolution to the interceptor stream

  {
    message: <Forward Resolution Message Object>
    subscription: <HTLC Interceptor Subscription Object>
  }

  @returns via Promise
*/
module.exports = ({message, subscription}) => {
  return new Promise((resolve, reject) => {
    // The callback is called once the resolution is written to the stream
    return subscription.write(message, err => {
      if (!!err) {
        return reject([503, 'UnexpectedErrorWritingForwardResolution', {err}]);
      }

      return resolve();
    });
  });
};
