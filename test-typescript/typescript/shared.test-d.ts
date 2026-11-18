import {expectType} from '../expect';
import type {HtlcState} from '../../typescript';

// The values of InvoiceHTLCState in lightning.proto
type InvoiceHtlcState =
  | 'ACCEPTED'
  | 'CANCELED'
  | 'FAILED'
  | 'PENDING_SETTLE'
  | 'SETTLED';

declare const state: InvoiceHtlcState;

expectType<HtlcState>()(state);
