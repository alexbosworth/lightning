import {expectType} from '../expect';
import {AuthenticatedLnd} from '../../lnd_grpc';
import {getInvoices, GetInvoicesResult} from '../../lnd_methods';

const lnd = {} as AuthenticatedLnd;
const limit = 100;
const token = 'token';
const is_unconfirmed = true;

// @ts-expect-error
getInvoices();
// @ts-expect-error
getInvoices({});
// @ts-expect-error
getInvoices({lnd, limit, token});
// @ts-expect-error
getInvoices({lnd, limit, token, is_unconfirmed});

expectType<GetInvoicesResult>()(await getInvoices({lnd}));
expectType<GetInvoicesResult>()(await getInvoices({lnd, limit}));
expectType<GetInvoicesResult>()(await getInvoices({lnd, limit, is_unconfirmed}));
expectType<GetInvoicesResult>()(await getInvoices({lnd, token}));
expectType<GetInvoicesResult>()(await getInvoices({lnd, token, is_unconfirmed}));

const [invoice] = (await getInvoices({lnd})).invoices;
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
  getInvoices({lnd}, (error, result) => {
    expectType<GetInvoicesResult>()(result);
  })
);
expectType<void>()(
  getInvoices({lnd, limit}, (error, result) => {
    expectType<GetInvoicesResult>()(result);
  })
);
expectType<void>()(
  getInvoices({lnd, limit, is_unconfirmed}, (error, result) => {
    expectType<GetInvoicesResult>()(result);
  })
);
expectType<void>()(
  getInvoices({lnd, token}, (error, result) => {
    expectType<GetInvoicesResult>()(result);
  })
);
expectType<void>()(
  getInvoices({lnd, token, is_unconfirmed}, (error, result) => {
    expectType<GetInvoicesResult>()(result);
  })
);
