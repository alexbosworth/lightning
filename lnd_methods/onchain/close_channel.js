const asyncAuto = require('async/auto');
const asyncify = require('async/asyncify');
const {chanNumber} = require('bolt07');
const {componentsOfTransaction} = require('@alexbosworth/blockchain');
const {returnResult} = require('asyncjs-util');
const {sizeOfTransaction} = require('@alexbosworth/blockchain');

const {addPeer} = require('./../peers');
const {getChannel} = require('./../info');
const {getPendingChannels} = require('./../offchain');
const {isChainFeeRate} = require('./../../lnd_requests');
const {isLnd} = require('./../../lnd_requests');

const closeUpdateVout = 0;
const defaultConfTarget = 6;
const {floor} = Math;
const {from} = Buffer;
const isEmpty = bytes => !bytes || !bytes.length;
const method = 'closeChannel';
const mtokensPerToken = 1e3;
const {trunc} = Math;
const txIdHex = txid => from(txid).reverse().toString('hex');
const type = 'default';

/** Close a channel.

  Either an id or a transaction id / transaction output index is required

  If cooperatively closing, pass a public key and socket to connect

  `max_tokens_per_vbyte` will be ignored when closing a peer initiated channel

  Requires `info:read`, `offchain:read`, `offchain:write`, `onchain:write`,
  `peers:write` permissions

  `max_tokens_per_vbyte` is not supported in LND 0.15.0 and below

  `is_graceful_close` is not supported in LND 0.17.5 and below

  To fee bump a pending RBF cooperative close, call again with a higher
  `tokens_per_vbyte`. RBF cooperative close requires LND with
  `protocol.rbf-coop-close` enabled

  A fee bump that cannot be paid for may not return until a close tx confirms

  A fee bump tx that the mempool rejects is still returned as pending

  On LND 0.21.8 and below, wait for a cooperative close to return before
  fee bumping it, a bump sent sooner may not return

  {
    [address]: <Request Sending Local Channel Funds To Address String>
    [id]: <Standard Format Channel Id String>
    [is_force_close]: <Is Force Close Bool>
    [is_graceful_close]: <Is Waiting For Pending Payments to Coop Close Bool>
    lnd: <Authenticated LND API Object>
    [max_tokens_per_vbyte]: <Fail Cooperative Close Above Fee Rate Number>
    [public_key]: <Peer Public Key String>
    [socket]: <Peer Socket String>
    [target_confirmations]: <Confirmation Target Number>
    [tokens_per_vbyte]: <Target Tokens Per Virtual Byte Number>
    [transaction_id]: <Transaction Id Hex String>
    [transaction_vout]: <Transaction Output Index Number>
  }

  @returns via cbk or Promise
  {
    [mtokens_per_vbyte]: <Close Transaction Fee Millitokens Per VByte Number>
    transaction_id: <Closing Transaction Id Hex String>
    transaction_vout: <Closing Transaction Vout Number>
  }
*/
module.exports = (args, cbk) => {
  return new Promise((resolve, reject) => {
    return asyncAuto({
      // Check arguments
      validate: cbk => {
        const targetConfs = args.target_confirmations;
        const txId = args.transaction_id;
        const vout = args.transaction_vout;

        const isDirectClose = !!txId && vout !== undefined;

        if (!!args.address && !!args.is_force_close) {
          return cbk([400, 'ExpectedCoopCloseWhenCloseAddressSpecified']);
        }

        if (!args.id && !isDirectClose) {
          return cbk([400, 'ExpectedIdOfChannelToClose']);
        }

        if (!isLnd({method, type, lnd: args.lnd})) {
          return cbk([400, 'ExpectedLndToExecuteChannelClose']);
        }

        if (!!args.public_key !== !!args.socket) {
          return cbk([400, 'ExpectedBothPublicKeyAndSocketForChannelClose']);
        }

        if (!!targetConfs && args.tokens_per_vbyte !== undefined) {
          return cbk([400, 'UnexpectedTokensPerVbyteForChannelClose']);
        }

        if (!!args.is_force_close && args.tokens_per_vbyte !== undefined) {
          return cbk([400, 'UnexpectedFeeSettingForForceCloseChannel']);
        }

        if (!isChainFeeRate(args.max_tokens_per_vbyte)) {
          return cbk([400, 'ExpectedValidMaxTokensPerVbyteForChannelClose']);
        }

        if (!isChainFeeRate(args.tokens_per_vbyte)) {
          return cbk([400, 'ExpectedValidTokensPerVbyteForChannelClose']);
        }

        return cbk();
      },

      // Add peer
      addPeer: ['validate', ({}, cbk) => {
        // Exit early and avoid adding peer when force close, unknown peer key
        if (!!args.is_force_close || !args.public_key) {
          return cbk();
        }

        return addPeer({
          lnd: args.lnd,
          public_key: args.public_key,
          socket: args.socket,
        },
        cbk);
      }],

      // Get a single channel
      getChannel: ['validate', ({}, cbk) => {
        if (!args.id) {
          return cbk(null, {
            // Pending channels have a lowercase funding tx id to match
            transaction_id: args.transaction_id.toLowerCase(),
            transaction_vout: args.transaction_vout,
          });
        }

        return getChannel({id: args.id, lnd: args.lnd}, cbk);
      }],

      // Get pending channels to see if this is a fee bump of a pending close
      getPending: ['validate', ({}, cbk) => {
        // Exit early when force closing, there is no fee to bump
        if (!!args.is_force_close) {
          return cbk();
        }

        return getPendingChannels({lnd: args.lnd}, cbk);
      }],

      // Determine if the channel already has a pending close
      isBump: ['getChannel', 'getPending', ({getChannel, getPending}, cbk) => {
        // Exit early when there are no pending channels to look at
        if (!getPending) {
          return cbk(null, false);
        }

        const closing = getPending.pending_channels.find(chan => {
          const isTxId = chan.transaction_id === getChannel.transaction_id;
          const isVout = chan.transaction_vout === getChannel.transaction_vout;

          return chan.is_closing && isTxId && isVout;
        });

        return cbk(null, !!closing);
      }],

      // Determine what the confirmations to confirm should be
      targetConf: ['validate', ({}, cbk) => {
        // Exit early when a chain fee cannot be specified
        if (!!args.is_force_close) {
          return cbk();
        }

        // Exit early when there is a chain fee rate specified
        if (!!args.tokens_per_vbyte) {
          return cbk();
        }

        return cbk(null, args.target_confirmations || defaultConfTarget);
      }],

      // Close out the channel
      closeChannel: [
        'addPeer',
        'getChannel',
        'isBump',
        'targetConf',
        ({getChannel, isBump, targetConf}, cbk) =>
      {
        let isFinished = false;
        const skippedVouts = new Map();
        const tokensPerVByte = args.tokens_per_vbyte;
        const transactionId = from(getChannel.transaction_id, 'hex');
        const transactionVout = getChannel.transaction_vout;

        const closeChannel = args.lnd[type][method]({
          channel_point: {
            funding_txid_bytes: transactionId.reverse(),
            output_index: transactionVout,
          },
          delivery_address: args.address || undefined,
          force: !!args.is_force_close,
          max_fee_per_vbyte: args.max_tokens_per_vbyte || undefined,
          no_wait: args.is_graceful_close || undefined,
          sat_per_vbyte: !!tokensPerVByte ? tokensPerVByte : undefined,
          target_conf: targetConf,
        });

        const finished = (err, res) => {
          if (!!isFinished) {
            return;
          }

          closeChannel.cancel();

          isFinished = true;

          return cbk(err, res);
        };

        closeChannel.on('data', chan => {
          switch (chan.update) {
          // A close update before a close tx result means a close confirmed
          case 'chan_close':
            if (!chan.chan_close || isEmpty(chan.chan_close.closing_txid)) {
              return finished([503, 'ExpectedClosingTransactionIdForClose']);
            }

            if (!chan.chan_close.success) {
              return finished([503, 'UnexpectedUnsuccessfulChannelClose']);
            }

            const closedTxId = txIdHex(chan.chan_close.closing_txid);

            // A close update has no vout, a skipped pending close tx does
            const skippedVout = skippedVouts.get(closedTxId);

            finished(null, {
              transaction_id: closedTxId,
              transaction_vout: skippedVout || closeUpdateVout,
            });
            break;

          case 'close_pending':
            if (!chan.close_pending) {
              return finished([503, 'ExpectedClosePendingData']);
            }

            if (chan.close_pending.output_index === undefined) {
              return finished([503, 'ExpectedOutputIndexForPendingChanClose']);
            }

            if (!chan.close_pending.txid) {
              return finished([503, 'ExpectedClosePendingTransactionId']);
            }

            const closeTxId = txIdHex(chan.close_pending.txid);
            const isLocalTx = !!chan.close_pending.local_close_tx;
            const updateRate = Number(chan.close_pending.fee_per_vbyte);

            // LND gets a whole rate: a uint64 field drops a fractional part
            const sentRate = trunc(tokensPerVByte);

            // An earlier offer of ours can be seen that is below the rate
            const isBelow = !!tokensPerVByte && updateRate < sentRate;

            // The peer's tx can be below the rate and still close a channel
            const isBelowRate = isLocalTx && isBelow;

            // A fee bump needs our own tx, a first close takes either side's
            const isPeerTxForBump = isBump && !isLocalTx;

            // Exit early when this RBF tx is the peer's or an earlier one
            if (!!updateRate && (isPeerTxForBump || isBelowRate)) {
              skippedVouts.set(closeTxId, chan.close_pending.output_index);

              return;
            }

            finished(null, {
              transaction_id: closeTxId,
              transaction_vout: chan.close_pending.output_index,
            });
            break;

          case 'confirmation':
            break;

          default:
            break;
          }

          return;
        });

        // The stream ending without a close tx result is unexpected
        closeChannel.on('end', () => {
          return finished([503, 'ExpectedClosePendingBeforeCloseChannelEnd']);
        });

        closeChannel.on('error', err => {
          return finished([503, 'UnexpectedCloseChannelError', {err}]);
        });

        closeChannel.on('status', () => {});

        return;
      }],

      // Get pending channels to find the raw close tx
      getClosing: ['closeChannel', ({}, cbk) => {
        // Exit early when force closing, the fee rate is not returned
        if (!!args.is_force_close) {
          return cbk();
        }

        return getPendingChannels({lnd: args.lnd}, (err, res) => {
          // Exit early when there is an error, the fee rate is left out
          if (!!err) {
            return cbk();
          }

          return cbk(null, res.pending_channels);
        });
      }],

      // Calculate the fee rate of the close tx
      feeRate: [
        'closeChannel',
        'getChannel',
        'getClosing',
        asyncify(({closeChannel, getChannel, getClosing}) =>
      {
        // Exit early when there are no pending channels to look at
        if (!getClosing) {
          return;
        }

        const pending = getClosing.find(chan => {
          const isTxId = chan.transaction_id === getChannel.transaction_id;
          const isVout = chan.transaction_vout === getChannel.transaction_vout;

          return isTxId && isVout;
        });

        const closeTxId = closeChannel.transaction_id;

        // Exit early when the pending close tx is not the returned one
        if (!pending || pending.close_transaction_id !== closeTxId) {
          return;
        }

        // Exit early when there is no raw close tx
        if (!pending.close_transaction) {
          return;
        }

        try {
          const transaction = pending.close_transaction;

          const {outputs} = componentsOfTransaction({transaction});
          const {vsize} = sizeOfTransaction({transaction});

          // The close tx spends the channel funding output
          const spent = outputs.reduce((sum, n) => sum + n.tokens, Number());

          const fee = pending.capacity - spent;

          // Exit early when the tx pays out more than the capacity
          if (fee < Number()) {
            return;
          }

          return floor(fee * mtokensPerToken / vsize);
        } catch (err) {
          // Exit early when the tx cannot be parsed, the rate is left out
          return;
        }
      })],

      // Final close result
      close: ['closeChannel', 'feeRate', ({closeChannel, feeRate}, cbk) => {
        return cbk(null, {
          mtokens_per_vbyte: feeRate,
          transaction_id: closeChannel.transaction_id,
          transaction_vout: closeChannel.transaction_vout,
        });
      }],
    },
    returnResult({reject, resolve, of: 'close'}, cbk));
  });
};
