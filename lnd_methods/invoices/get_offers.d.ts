import {
  AuthenticatedLightningArgs,
  AuthenticatedLightningMethod,
  PaginationArgs,
} from '../../typescript';

export type GetOffersArgs = AuthenticatedLightningArgs<PaginationArgs>;

export type GetOffersResult = {
  /** Next Opaque Paging Token */
  next?: string;
  offers: {
    /** Offer Created At ISO 8601 Date */
    created_at: string;
    /** Offer Hash Hex String */
    id: string;
    /** Offer Index */
    index: number;
    /** Offer is Disabled */
    is_disabled: boolean;
    /** BOLT 12 Encoded Offer */
    offer: string;
  }[];
};

/**
 * Get created BOLT 12 offers
 *
 * If a next token is returned, pass it to get another page of offers
 *
 * Requires `invoices:read` permission
 *
 * Requires LND started with `protocol.bolt12-offers` and `db.use-native-sql`
 *
 * This method is not supported in LND 0.21.8 and below
 */
export const getOffers: AuthenticatedLightningMethod<
  GetOffersArgs,
  GetOffersResult
>;
