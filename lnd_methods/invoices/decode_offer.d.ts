import {
  AuthenticatedLightningArgs,
  AuthenticatedLightningMethod,
} from '../../typescript';

export type DecodeOfferArgs = AuthenticatedLightningArgs<{
  /** BOLT 12 Encoded Offer */
  offer: string;
}>;

export type DecodeOfferResult = {
  /** Amount In Currency Minor Units */
  amount?: string;
  /** Chain Id Hex Strings */
  chains: string[];
  /** ISO 4217 Currency Code */
  currency?: string;
  /** Offer Description */
  description?: string;
  /** Offer Expires At ISO 8601 Date */
  expires_at?: string;
  features: {
    /** BOLT 09 Feature Bit */
    bit: number;
    /** Feature Support is Required */
    is_required: boolean;
    /** Feature Type, when the feature bit is known */
    type?: string;
  }[];
  /** Offer Hash Hex String */
  id: string;
  /** Issuer Identifier */
  issuer?: string;
  /** Issuer Node Public Key Hex String */
  issuer_id?: string;
  /**
   * Maximum Items Per Invoice
   *
   * `Number.MAX_SAFE_INTEGER` when there is no limit
   */
  max_quantity?: number;
  /** Amount Per Item Millitokens */
  mtokens?: string;
  paths?: {
    hops: {
      /** Encrypted Recipient Data Hex String */
      encrypted_data: string;
      /** Blinded Relaying Node Public Key Hex String */
      relay_key: string;
    }[];
    /** Introduction Node Edge Format Channel Id */
    introduction_edge?: string;
    /** Introduction Node Public Key Hex String */
    introduction_node?: string;
    /** First Hop Path Key Public Key Hex String */
    key: string;
  }[];
};

/**
 * Get decoded BOLT 12 offer details
 *
 * Requires `invoices:read` permission
 *
 * This method is not supported in LND 0.21.8 and below
 */
export const decodeOffer: AuthenticatedLightningMethod<
  DecodeOfferArgs,
  DecodeOfferResult
>;
