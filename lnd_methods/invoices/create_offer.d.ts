import {
  AuthenticatedLightningArgs,
  AuthenticatedLightningMethod,
} from '../../typescript';

export type CreateOfferArgs = AuthenticatedLightningArgs<{
  /** Avoid Public Key Hex Strings */
  blinded_path_avoid?: string[];
  /** Hops Per Path With Dummy Hops */
  blinded_path_hops?: number;
  /** Minimum Real Hops Per Path */
  blinded_path_min_real_hops?: number;
  /** Maximum Blinded Paths */
  blinded_paths_max?: number;
  /** Offer Description, required when there is an amount */
  description?: string;
  /** Offer Expires At ISO 8601 Date */
  expires_at?: string;
  /** Name Node Instead Of Blinded Paths */
  is_public_key_revealed?: boolean;
  /** Maximum Items Per Invoice, 1 when not set */
  max_quantity?: number;
  /** Amount Per Item Millitokens */
  mtokens?: string;
  /** Amount Per Item Tokens */
  tokens?: number;
}>;

export type CreateOfferResult = {
  /** Offer Hash Hex String */
  id: string;
  /** BOLT 12 Encoded Offer */
  offer: string;
};

/**
 * Create a BOLT 12 offer
 *
 * Requires `invoices:write` permission
 *
 * Requires LND started with `protocol.bolt12-offers` and `db.use-native-sql`
 *
 * This method is not supported in LND 0.21.8 and below
 *
 * `blinded_path` options cannot be used with `is_public_key_revealed`
 */
export const createOffer: AuthenticatedLightningMethod<
  CreateOfferArgs,
  CreateOfferResult
>;
