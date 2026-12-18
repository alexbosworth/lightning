import {
  AuthenticatedLightningArgs,
  AuthenticatedLightningSubscription,
} from '../../typescript';

export type SubscribeToInvoiceArgs = AuthenticatedLightningArgs<{
  /** Invoice Payment Hash Hex String */
  id: string;
}>;

export type SubscribeToInvoiceInvoiceUpdatedEvent = {
  /** Fallback Chain Address */
  chain_address: string;
  /** Settled at ISO 8601 Date */
  confirmed_at?: string;
  /** Confirming Tokens */
  confirming: number;
  /** Confirming Millitokens */
  confirming_mtokens: string;
  /** ISO 8601 Date */
  created_at: string;
  /** Description */
  description: string;
  /** Description Hash Hex String */
  description_hash: string;
  /** ISO 8601 Date */
  expires_at: string;
  features: {
    /** BOLT 09 Feature Bit */
    bit: number;
    /** Feature is Known */
    is_known: boolean;
    /** Feature Support is Required To Pay */
    is_required: boolean;
    /** Feature Type */
    type: string;
  }[];
  /** Held Tokens */
  held: number;
  /** Held Millitokens */
  held_mtokens: string;
  /** Payment Hash */
  id: string;
  /** Invoice is Canceled */
  is_canceled?: boolean;
  /** Invoice is Confirmed */
  is_confirmed: boolean;
  /**
   * Invoice is Pending Final Settlement
   *
   * not supported on LND 0.21.8 and below
   */
  is_confirming?: boolean | undefined;
  /** HTLC is Held */
  is_held?: boolean;
  /** Invoice is Private */
  is_private: boolean;
  /**
   * True when LND committed to releasing the invoice preimage.
   *
   * Not supported on LND 0.21.8 and below.
   */
  is_secret_revealed?: boolean | undefined;
  /** Invoiced Millitokens */
  mtokens: string;
  /** Payment Identifying Secret Hex String */
  payment?: string;
  payments: {
    /** Payment Settled At ISO 8601 Date */
    confirmed_at?: string;
    /** Payment Held Since ISO 860 Date */
    created_at: string;
    /** Payment Held Since Block Height */
    created_height: number;
    /** Incoming Payment Through Channel Id */
    in_channel: string;
    /** Payment is Canceled */
    is_canceled: boolean;
    /** Payment is Confirmed */
    is_confirmed: boolean;
    /**
     * Payment is Pending Final Settlement
     *
     * not supported on LND 0.21.8 and below
     */
    is_confirming: boolean;
    /** Payment is Held */
    is_held: boolean;
    /** Secret Preimage is Revealed */
    is_secret_revealed: boolean;
    messages: {
      /** Message Type number */
      type: string;
      /** Raw Value Hex String */
      value: string;
    }[];
    /** Incoming Payment Millitokens */
    mtokens: string;
    /** Pending Payment Channel HTLC Index */
    pending_index?: number;
    /** HTLC CLTV Timeout Height */
    timeout: number;
    /** Payment Tokens */
    tokens: number;
    /** Total Payment Millitokens */
    total_mtokens?: string;
  }[];
  /** Received Tokens */
  received: number;
  /** Received Millitokens */
  received_mtokens: string;
  /** Bolt 11 Invoice */
  request: string;
  routes: {
    /** Base Routing Fee In Millitokens */
    base_fee_mtokens: number;
    /** Standard Format Channel Id */
    channel: string;
    /** CLTV Blocks Delta */
    cltv_delta: number;
    /** Fee Rate In Millitokens Per Million */
    fee_rate: number;
    /** Public Key Hex String */
    public_key: string;
  }[][];
  /** Secret Preimage Hex String*/
  secret: string;
  /** Tokens */
  tokens: number;
};

/**
 * Subscribe to an invoice
 *
 * LND built with `invoicesrpc` tag is required
 *
 * Requires `invoices:read` permission
 *
 * `is_confirming` and `is_secret_revealed` are not supported on LND 0.21.8 and
 * below
 *
 * LND 0.22.0 sends no `is_confirming` update after the first update unless
 * `invoices.usestatuspendingsettle` is set
 */
export const subscribeToInvoice: AuthenticatedLightningSubscription<SubscribeToInvoiceArgs>;
