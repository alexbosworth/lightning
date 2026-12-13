import {
  AuthenticatedLightningArgs,
  AuthenticatedLightningMethod,
} from '../../typescript';
import type {MergeExclusive} from '../../typescript/merge_exclusive';

type BroadcastChainTransactionFeeRateLimit = MergeExclusive<
  {
    /** Allow Any Fee Rate */
    is_without_fee_rate_limit?: boolean;
  },
  {
    /** Fee Rate Ceiling Tokens Per VByte */
    max_tokens_per_vbyte?: number;
  }
>;

type BroadcastChainTransactionSingle = {
  /** Transaction Label */
  description?: string;
  is_without_fee_rate_limit?: never;
  max_tokens_per_vbyte?: never;
  parent_transactions?: never;
};

type BroadcastChainTransactionPackage =
  BroadcastChainTransactionFeeRateLimit & {
    description?: never;
    /** Unconfirmed Parent Raw Transaction Hex */
    parent_transactions: string[];
  };

export type BroadcastChainTransactionArgs = AuthenticatedLightningArgs<
  (BroadcastChainTransactionSingle | BroadcastChainTransactionPackage) & {
    /** Transaction Hex */
    transaction: string;
  }
>;

export type BroadcastChainTransactionResult = {
  /** Transaction Id Hex String */
  id: string;
  /** Replaced Transaction Id Hex Strings */
  replaced_transaction_ids?: string[];
};

/**
 * Publish a raw blockchain transaction to Blockchain network peers
 *
 * Requires LND built with `walletrpc` tag
 *
 * Requires `onchain:write` permission
 *
 * `parent_transactions` are unconfirmed transactions that `transaction`
 * spends, published together with it so a parent can be accepted through
 * its child's fee. This requires a bitcoind backend running Bitcoin Core
 * 28.0 or above: a neutrino backend publishes each transaction without a
 * mempool check, and btcd does not support it
 *
 * `description` is not supported with `parent_transactions`
 *
 * `parent_transactions`, `max_tokens_per_vbyte` and
 * `is_without_fee_rate_limit` are not supported in LND 0.21.1 and below
 */
export const broadcastChainTransaction: AuthenticatedLightningMethod<
  BroadcastChainTransactionArgs,
  BroadcastChainTransactionResult
>;
