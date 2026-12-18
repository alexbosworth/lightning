const asyncAuto = require('async/auto');
const asyncify = require('async/asyncify');
const {returnResult} = require('asyncjs-util');

const {isLnd} = require('./../../lnd_requests');

const asMs = sec => Number(sec) * 1e3;
const bufferAsHex = buffer => buffer.toString('hex');
const expiresAt = lock => new Date(asMs(lock.expiration)).toISOString();
const {isArray} = Array;
const {isBuffer} = Buffer;
const method = 'listLeases';
const type = 'wallet';
const unsuppportedErr = /unknown/;

/** Get locked unspent transaction outputs

  Requires `onchain:read` permission

  Requires LND built with `walletrpc` build tag

  This method is not supported on LND 0.12.1 and below

  `output_script`, `tokens` are not supported on LND 0.15.0 and below

  {
    lnd: <Authenticated LND API Object>
  }

  @returns via cbk or Promise
  {
    utxos: [{
      [lock_expires_at]: <Lock Expires At ISO 8601 Date String>
      lock_id: <Locking Id Hex String>
      [output_script]: <Outpoint Output Script Hex String>
      [tokens]: <Token Value of Outpoint Number>
      transaction_id: <Transaction Id Hex String>
      transaction_vout: <Transaction Output Index Number>
    }]
  }
*/
module.exports = ({lnd}, cbk) => {
  return new Promise((resolve, reject) => {
    return asyncAuto({
      // Check arguments
      validate: cbk => {
        if (!isLnd({lnd, method, type})) {
          return cbk([400, 'ExpectedLndToGetLockedUtxos']);
        }

        return cbk();
      },

      // Query to list leased UTXOs
      getLockedUtxos: ['validate', ({}, cbk) => {
        return lnd[type][method]({}, (err, res) => {
          // LND 0.12.1 and below do not support listing leases
          if (!!err && unsuppportedErr.test(err.details)) {
            return cbk([501, 'BackingLndDoesNotSupportGettingLockedUtxos']);
          }

          if (!!err) {
            return cbk([503, 'UnexpectedErrorGettingLockedUtxos', {err}]);
          }

          if (!res) {
            return cbk([503, 'ExpectedResponseToGetLockedUtxoRequest']);
          }

          if (!isArray(res.locked_utxos)) {
            return cbk([503, 'ExpectedExpirationDateForLockedUtxo']);
          }

          if (!!res.locked_utxos.filter(n => !isBuffer(n.pk_script)).length) {
            return cbk([503, 'ExpectedPkScriptForLockedUtxosInResponse']);
          }

          return cbk(null, res.locked_utxos);
        });
      }],

      // Map the leases into the final format
      utxos: ['getLockedUtxos', asyncify(({getLockedUtxos}) => {
        try {
          const utxos = getLockedUtxos.map(lock => ({
            // A lease with no expiry has no lock expiration date
            lock_expires_at: !!lock.no_expiry ? undefined : expiresAt(lock),
            lock_id: bufferAsHex(lock.id),
            output_script: bufferAsHex(lock.pk_script) || undefined,
            tokens: Number(lock.value) || undefined,
            transaction_id: lock.outpoint.txid_str,
            transaction_vout: lock.outpoint.output_index,
          }));

          return {utxos};
        } catch (err) {
          throw [503, 'UnexpectedErrorParsingLockedUtxosResponse'];
        }
      })],
    },
    returnResult({reject, resolve, of: 'utxos'}, cbk));
  });
};
