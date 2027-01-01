import {
  AuthenticatedLightningArgs,
  AuthenticatedLightningMethod,
} from '../../typescript';

export type DisableOfferArgs = AuthenticatedLightningArgs<{
  /** Offer Hash Hex String */
  id: string;
}>;

/**
 * Disable a BOLT 12 offer
 *
 * A disabled offer cannot be paid, even for an invoice that it already issued
 *
 * Requires `invoices:write` permission
 *
 * Requires LND started with `protocol.bolt12-offers` and `db.use-native-sql`
 *
 * This method is not supported in LND 0.21.8 and below
 */
export const disableOffer: AuthenticatedLightningMethod<DisableOfferArgs>;
