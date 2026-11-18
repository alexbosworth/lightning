import * as events from 'events';
import {expectType} from '../expect';
import {AuthenticatedLnd} from '../../lnd_grpc';
import {
  subscribeToInvoices,
  SubscribeToInvoicesInvoiceUpdatedEvent,
} from '../../lnd_methods';

const lnd = {} as AuthenticatedLnd;
const added_after = 0;
const confirmed_after = 0;
const restart_delay_ms = 0;

// @ts-expect-error
subscribeToInvoices();
// @ts-expect-error
subscribeToInvoices({});

expectType<events.EventEmitter>()(subscribeToInvoices({lnd}));
expectType<events.EventEmitter>()(subscribeToInvoices({lnd, added_after}));
expectType<events.EventEmitter>()(subscribeToInvoices({lnd, confirmed_after}));
expectType<events.EventEmitter>()(subscribeToInvoices({lnd, restart_delay_ms}));

const invoice = {} as SubscribeToInvoicesInvoiceUpdatedEvent;
const [payment] = invoice.payments;

// @ts-expect-error
invoice.confirming;
// @ts-expect-error
invoice.confirming_mtokens;
// @ts-expect-error
invoice.held;
// @ts-expect-error
invoice.held_mtokens;

if ('is_secret_revealed' in invoice) {
  expectType<boolean | undefined>()(invoice.is_secret_revealed);
}

expectType<boolean>()(payment.is_confirming);
expectType<boolean>()(payment.is_secret_revealed);
