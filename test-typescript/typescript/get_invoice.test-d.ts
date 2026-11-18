import {expectType} from '../expect';
import {AuthenticatedLnd} from '../../lnd_grpc';
import {getInvoice, GetInvoiceResult} from '../../lnd_methods';

const lnd = {} as AuthenticatedLnd;
const id = Buffer.alloc(32).toString('hex');

// @ts-expect-error
getInvoice();
// @ts-expect-error
getInvoice({});
// @ts-expect-error
getInvoice({id});
// @ts-expect-error
getInvoice({lnd});

expectType<GetInvoiceResult>()(await getInvoice({lnd, id}));

const invoice = await getInvoice({lnd, id});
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

expectType<void>()(
  getInvoice({lnd, id}, (error, result) => {
    expectType<GetInvoiceResult>()(result);
  })
);
