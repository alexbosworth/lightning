import {
  AuthenticatedLightningArgs,
  AuthenticatedLightningMethod,
} from '../../typescript';

export type EnableOfferArgs = AuthenticatedLightningArgs<{
  /** Offer Hash Hex String */
  id: string;
}>;

/**
 * Enable a disabled BOLT 12 offer
 *
 * Requires `invoices:write` permission
 *
 * Requires LND started with `protocol.bolt12-offers` and `db.use-native-sql`
 *
 * This method is not supported in LND 0.21.8 and below
 */
export const enableOffer: AuthenticatedLightningMethod<EnableOfferArgs>;
