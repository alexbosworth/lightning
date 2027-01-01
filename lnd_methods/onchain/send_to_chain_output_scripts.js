const asyncAuto = require('async/auto');
const asyncify = require('async/asyncify');
const {idForTransaction} = require('@alexbosworth/blockchain');
const {returnResult} = require('asyncjs-util');

const {feeRateAsTokensPerKw} = require('./../../lnd_requests');
const {isAmount} = require('./../../bolt00');
const {isLnd} = require('./../../lnd_requests');

const bufferAsHex = buffer => buffer.toString('hex');
const hexAsBuffer = hex => Buffer.from(hex, 'hex');
const initialConfirmationCount = 0;
const {isArray} = Array;
const {isBuffer} = Buffer;
const isFeeMtokens = n => isSafeInteger(n) && n > 0;
const {isSafeInteger} = Number;
const isTokens = n => isAmount(String(n));
const method = 'sendOutputs';
const minFeeRate = 1;
const strategy = type => !type ? undefined : `STRATEGY_${type.toUpperCase()}`;
const sumOf = arr => arr.reduce((sum, n) => sum + n, Number());
const type = 'wallet';
const unconfirmedConfCount = 0;

/** Send on-chain funds to multiple output scripts

  `utxo_selection` methods: 'largest', 'random'

  Requires `onchain:write` permission

  Requires LND compiled with `walletrpc` build tag

  `utxo_selection` is not supported in LND 0.17.5 and below

  `fee_mtokens_per_vbyte` is an alternative to `fee_tokens_per_vbyte`, only
  one of them can be set

  A fractional `fee_tokens_per_vbyte` or a `fee_mtokens_per_vbyte` is rounded
  up to whole tokens per 1000 weight units

  {
    [description]: <Transaction Label String>
    [fee_mtokens_per_vbyte]: <Chain Fee Millitokens Per Virtual Byte Number>
    [fee_tokens_per_vbyte]: <Chain Fee Tokens Per Virtual Byte Number>
    lnd: <Authenticated LND API Object>
    send_to: [{
      script: <output Script Hex String>
      tokens: <Tokens Number>
    }]
    [utxo_confirmations]: <Minimum Confirmations for UTXO Selection Number>
    [utxo_selection]: <Select UTXOs Using Method String>
  }

  @returns via cbk or Promise
  {
    confirmation_count: <Total Confirmations Number>
    id: <Transaction Id Hex String>
    is_confirmed: <Transaction Is Confirmed Bool>
    is_outgoing: <Transaction Is Outgoing Bool>
    tokens: <Transaction Tokens Number>
    transaction: <Raw Transaction Hex String>
  }
*/
module.exports = (args, cbk) => {
  return new Promise((resolve, reject) => {
    return asyncAuto({
      // Check arguments
      validate: cbk => {
        const feeMtokens = args.fee_mtokens_per_vbyte;
        const feeTokens = args.fee_tokens_per_vbyte;

        if (feeMtokens !== undefined && feeTokens !== undefined) {
          return cbk([400, 'ExpectedEitherFeeMtokensOrTokensPerVbyteNotBoth']);
        }

        if (feeMtokens !== undefined && !isFeeMtokens(feeMtokens)) {
          return cbk([400, 'ExpectedPositiveFeeMtokensPerVbyteToSendToChain']);
        }

        if (!isAmount(feeTokens)) {
          return cbk([400, 'ExpectedValidFeeTokensPerVbyteToSendToChain']);
        }

        if (!isLnd({method, type, lnd: args.lnd})) {
          return cbk([400, 'ExpectedLndToSendToChainOutputScripts']);
        }

        if (!isArray(args.send_to) || !args.send_to.length) {
          return cbk([400, 'ExpectedSendToOutputScriptsAndTokens']);
        }

        // Tokens are sent as a string, where a fraction becomes another amount
        if (!args.send_to.every(n => isTokens(n.tokens))) {
          return cbk([400, 'ExpectedWholeNumberAmountsToSendToScripts']);
        }

        return cbk();
      },

      send: ['validate', ({}, cbk) => {
        // The fee rate is sent as whole tokens per kw, rounded up
        const {tokens_per_kw} = feeRateAsTokensPerKw({
          mtokens_per_vbyte: args.fee_mtokens_per_vbyte,
          tokens_per_vbyte: args.fee_tokens_per_vbyte || minFeeRate,
        });

        return args.lnd[type][method]({
          coin_selection_strategy: strategy(args.utxo_selection),
          label: args.description || undefined,
          min_confs: args.utxo_confirmations || undefined,
          outputs: args.send_to.map(output => ({
            pk_script: hexAsBuffer(output.script),
            value: output.tokens.toString(),
          })),
          sat_per_kw: tokens_per_kw,
          spend_unconfirmed: args.utxo_confirmations === unconfirmedConfCount,
        },
        (err, res) => {
          if (!!err) {
            return cbk([500, 'UnexpectedSendToChainOutputScriptsErr', {err}]);
          }

          if (!res) {
            return cbk([500, 'ExpectedResponseForSendToChainOutputsRequest']);
          }

          return cbk(null, res);
        });
      }],

      // Map the send response into the final format
      sent: ['send', asyncify(({send}) => {
        try {
          idForTransaction({transaction: bufferAsHex(send.raw_tx)});
        } catch (err) {
          throw [500, 'ExpectedRawTransactionInSendToOutputsResponse'];
        }

        const transaction = bufferAsHex(send.raw_tx);

        return {
          transaction,
          confirmation_count: initialConfirmationCount,
          id: idForTransaction({transaction}).id,
          is_confirmed: false,
          is_outgoing: true,
          tokens: sumOf(args.send_to.map(({tokens}) => Number(tokens))),
        };
      })],
    },
    returnResult({reject, resolve, of: 'sent'}, cbk));
  });
};
