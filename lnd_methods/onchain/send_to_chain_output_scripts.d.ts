import {
  AuthenticatedLightningArgs,
  AuthenticatedLightningMethod,
  UtxoSelection,
} from '../../typescript';
import type {MergeExclusive} from '../../typescript/merge_exclusive';

type SendToChainOutputScriptsFeeRate = MergeExclusive<
  {
    /** Chain Fee Millitokens Per Virtual Byte Number */
    fee_mtokens_per_vbyte?: number;
  },
  {
    /** Chain Fee Tokens Per Virtual Byte Number */
    fee_tokens_per_vbyte?: number;
  }
>;

export type SendToChainOutputScriptsArgs = AuthenticatedLightningArgs<
  SendToChainOutputScriptsFeeRate & {
    /** Transaction Label String */
    description?: string;
    send_to: {
      /** Output Script Hex String */
      script: string;
      /** Tokens Number */
      tokens: number;
    }[];
    /** Minimum Confirmations for UTXO Selection Number */
    utxo_confirmations?: number;
    /** Select UTXOs Using Method String */
    utxo_selection?: UtxoSelection;
  }
>;

export type SendToChainOutputScriptsResult = {
  /** Total Confirmations Number */
  confirmation_count: number;
  /** Transaction Id Hex String */
  id: string;
  /** Transaction Is Confirmed Bool */
  is_confirmed: boolean;
  /** Transaction Is Outgoing Bool */
  is_outgoing: boolean;
  /** Transaction Tokens Number */
  tokens: number;
  /** Raw Transaction Hex String */
  transaction: string;
};

/**
 * Send on-chain funds to multiple output scripts
 *
 * Requires `onchain:write` permission
 *
 * Requires LND compiled with `walletrpc` build tag
 *
 * `utxo_selection` is not supported in LND 0.17.5 and below
 *
 * `fee_mtokens_per_vbyte` is an alternative to `fee_tokens_per_vbyte`, only
 * one of them can be set
 *
 * A fractional `fee_tokens_per_vbyte` or a `fee_mtokens_per_vbyte` is rounded
 * up to whole tokens per 1000 weight units
 */
export const sendToChainOutputScripts: AuthenticatedLightningMethod<
  SendToChainOutputScriptsArgs,
  SendToChainOutputScriptsResult
>;
