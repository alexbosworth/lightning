import * as events from 'events';
import {expectType} from '../expect';
import {AuthenticatedLnd} from '../../lnd_grpc';
import {
  subscribeToInvoice,
  SubscribeToInvoiceInvoiceUpdatedEvent,
} from '../../lnd_methods';

const lnd = {} as AuthenticatedLnd;
const id = '00';

// @ts-expect-error
subscribeToInvoice();
// @ts-expect-error
subscribeToInvoice({});
// @ts-expect-error
subscribeToInvoice({id});
// @ts-expect-error
subscribeToInvoice({lnd});

expectType<events.EventEmitter>()(subscribeToInvoice({lnd, id}));

const invoice = {} as SubscribeToInvoiceInvoiceUpdatedEvent;
const [payment] = invoice.payments;

expectType<number>()(invoice.confirming);
expectType<string>()(invoice.confirming_mtokens);
expectType<number>()(invoice.held);
expectType<string>()(invoice.held_mtokens);

if ('is_confirming' in invoice && 'is_secret_revealed' in invoice) {
  expectType<boolean | undefined>()(invoice.is_confirming);
  expectType<boolean | undefined>()(invoice.is_secret_revealed);
}

expectType<boolean>()(payment.is_confirming);
expectType<boolean>()(payment.is_secret_revealed);
