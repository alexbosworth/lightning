const asyncAuto = require('async/auto');
const {returnResult} = require('asyncjs-util');

const {isAmount} = require('./../../bolt00');
const {isChainFeeRate} = require('./../../lnd_requests');
const {isLnd} = require('./../../lnd_requests');

const defaultConfTarget = 6;
const {floor} = Math;
const hasDuplicates = arr => new Set(arr).size !== arr.length;
const initialConfirmationCount = 0;
const {isArray} = Array;
const method = 'sendMany';
const OPEN = 1;
const unconfirmedConfCount = 0;
const strategy = type => !type ? undefined : `STRATEGY_${type.toUpperCase()}`;
const {stringify} = JSON;
const sumOf = arr => arr.reduce((sum, n) => sum + n, Number());
const type = 'default';

/** Send tokens to multiple destinations in a blockchain transaction.

  `utxo_selection` methods: 'largest', 'random'

  Requires `onchain:write` permission

  `utxo_confirmations` is not supported on LND 0.11.1 or below

  `utxo_selection` is not supported in LND 0.17.5 and below

  {
    [description]: <Transaction Label String>
    [fee_tokens_per_vbyte]: <Chain Fee Tokens Per Virtual Byte Number>
    lnd: <Authenticated LND API Object>
    [log]: <Log Function>
    send_to: [{
      address: <Address String>
      tokens: <Tokens Number>
    }]
    [target_confirmations]: <Confirmations To Wait Number>
    [utxo_confirmations]: <Minimum Confirmations for UTXO Selection Number>
    [utxo_selection]: <Select UTXOs Using Method String>
    [wss]: [<Web Socket Server Object>]
  }

  @returns via cbk or Promise
  {
    confirmation_count: <Total Confirmations Number>
    id: <Transaction Id Hex String>
    is_confirmed: <Transaction Is Confirmed Bool>
    is_outgoing: <Transaction Is Outgoing Bool>
    tokens: <Transaction Tokens Number>
  }
*/
module.exports = (args, cbk) => {
  return new Promise((resolve, reject) => {
    return asyncAuto({
      // Check arguments
      validate: cbk => {
        if (!isChainFeeRate(args.fee_tokens_per_vbyte)) {
          return cbk([400, 'ExpectedValidFeeRateWhenSendingToAddresses']);
        }

        if (!isLnd({method, type, lnd: args.lnd})) {
          return cbk([400, 'ExpectedLndToSendToChainAddresses']);
        }

        if (!isArray(args.send_to) || !args.send_to.length) {
          return cbk([400, 'ExpectedSendToAddressesAndTokens']);
        }

        if (args.send_to.find(({address, tokens}) => !address || !tokens)) {
          return cbk([400, 'ExpectedAddrsAndTokensWhenSendingToAddresses']);
        }

        // Outputs are sent as a map, which only has one amount for an address
        if (hasDuplicates(args.send_to.map(({address}) => address))) {
          return cbk([400, 'UnexpectedDuplicateAddrWhenSendingToAddresses']);
        }

        if (!args.send_to.every(({tokens}) => isAmount(tokens))) {
          return cbk([400, 'ExpectedValidAmountsWhenSendingToAddresses']);
        }

        if (!!args.wss && !isArray(args.wss)) {
          return cbk([400, 'ExpectedWssArrayForSendToChainAddresses']);
        }

        if (!!args.wss && !args.log) {
          return cbk([400, 'ExpectedLogForChainSendWebSocketAnnouncement']);
        }

        return cbk();
      },

      // Determine what the confirmations to confirm should be
      targetConf: ['validate', ({}, cbk) => {
        // Exit early when there is a chain fee rate specified
        if (!!args.fee_tokens_per_vbyte) {
          return cbk();
        }

        return cbk(null, args.target_confirmations || defaultConfTarget);
      }],

      send: ['targetConf', ({targetConf}, cbk) => {
        const AddrToAmount = {};

        args.send_to
          .forEach(({address, tokens}) => AddrToAmount[address] = tokens);

        const send = {
          AddrToAmount,
          coin_selection_strategy: strategy(args.utxo_selection),
          label: args.description || undefined,
          min_confs: args.utxo_confirmations || undefined,
          sat_per_vbyte: args.fee_tokens_per_vbyte || undefined,
          spend_unconfirmed: args.utxo_confirmations === unconfirmedConfCount,
          target_conf: targetConf,
        };

        return args.lnd.default.sendMany(send, (err, res) => {
          if (!!err) {
            return cbk([500, 'UnexpectedSendManyError', {err}]);
          }

          if (!res) {
            return cbk([500, 'ExpectedResponseFromSendManyRequest']);
          }

          if (!res.txid) {
            return cbk([500, 'ExpectedTxIdForSendManyTransaction', res]);
          }

          const row = {
            confirmation_count: initialConfirmationCount,
            id: res.txid,
            is_confirmed: false,
            is_outgoing: true,
            // LND is not sent the fraction of an amount
            tokens: sumOf(args.send_to.map(({tokens}) => floor(tokens))),
          };

          if (!!args.wss) {
            args.wss.forEach(({clients}) => {
              // Client is a Set not an array so .filter cannot be used
              return clients.forEach(client => {
                if (!client || client.readyState !== OPEN) {
                  return;
                }

                try {
                  return client.send(stringify(row));
                } catch (err) {
                  return args.log([500, 'BroadcastFailure', {err}]);
                }
              });
            });
          }

          return cbk(null, row);
        });
      }],
    },
    returnResult({reject, resolve, of: 'send'}, cbk));
  });
};
