import {expectType} from '../expect';
import {AuthenticatedLnd} from '../../lnd_grpc';
import {
  broadcastChainTransaction,
  BroadcastChainTransactionResult,
} from '../../lnd_methods';

const lnd = {} as AuthenticatedLnd;
const transaction = '010000000111111111111111111111111111111111111111111111111111111111111111110000000000ffffffff010100000000000000015100000000';
const description = 'description';

// @ts-expect-error
broadcastChainTransaction();
// @ts-expect-error
broadcastChainTransaction({});
// @ts-expect-error
broadcastChainTransaction({description});
// @ts-expect-error
broadcastChainTransaction({lnd});
// @ts-expect-error
broadcastChainTransaction({lnd, description});

expectType<BroadcastChainTransactionResult>()(
  await broadcastChainTransaction({lnd, transaction})
);
expectType<BroadcastChainTransactionResult>()(
  await broadcastChainTransaction({lnd, transaction, description})
);

expectType<void>()(
  broadcastChainTransaction({lnd, transaction}, (error, result) => {
    expectType<BroadcastChainTransactionResult>()(result);
  })
);
expectType<void>()(
  broadcastChainTransaction(
    {lnd, transaction, description},
    (error, result) => {
      expectType<BroadcastChainTransactionResult>()(result);
    }
  )
);

const is_without_fee_rate_limit = true;
const max_tokens_per_vbyte = 5;
const parent_transactions = [transaction];

const bothLimits = {
  is_without_fee_rate_limit,
  lnd,
  max_tokens_per_vbyte,
  parent_transactions,
  transaction,
};

// @ts-expect-error
broadcastChainTransaction(bothLimits); // Only one fee rate limit setting

const labeledPackage = {description, lnd, parent_transactions, transaction};

// @ts-expect-error
broadcastChainTransaction(labeledPackage); // No label with parents

const labeledEmpty = {description, lnd, parent_transactions: [], transaction};

// @ts-expect-error
broadcastChainTransaction(labeledEmpty); // No label with an empty list

// @ts-expect-error
broadcastChainTransaction({lnd, max_tokens_per_vbyte, transaction});

// @ts-expect-error
broadcastChainTransaction({is_without_fee_rate_limit, lnd, transaction});

expectType<BroadcastChainTransactionResult>()(
  await broadcastChainTransaction({lnd, parent_transactions, transaction})
);
expectType<BroadcastChainTransactionResult>()(
  await broadcastChainTransaction({
    lnd,
    max_tokens_per_vbyte,
    parent_transactions,
    transaction,
  })
);
expectType<BroadcastChainTransactionResult>()(
  await broadcastChainTransaction({
    is_without_fee_rate_limit,
    lnd,
    parent_transactions,
    transaction,
  })
);
