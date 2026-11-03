import {expectType} from '../expect';
import {AuthenticatedLnd} from '../../lnd_grpc';
import {createFundedPsbt, CreateFundedPsbtResult} from '../../lnd_methods';

const lnd = {} as AuthenticatedLnd;

const fee_mtokens_per_vbyte = 2500;
const fee_tokens_per_vbyte = 2.5;
const outputs = [{script: Buffer.alloc(34).toString('hex'), tokens: 1}];

// @ts-expect-error
createFundedPsbt();
// @ts-expect-error
createFundedPsbt({});
// @ts-expect-error
createFundedPsbt({outputs});
// @ts-expect-error
createFundedPsbt({lnd, fee_mtokens_per_vbyte, fee_tokens_per_vbyte}); // Only one fee rate

expectType<CreateFundedPsbtResult>()(await createFundedPsbt({lnd}));
expectType<CreateFundedPsbtResult>()(
  await createFundedPsbt({lnd, fee_mtokens_per_vbyte, outputs})
);
expectType<CreateFundedPsbtResult>()(
  await createFundedPsbt({lnd, fee_tokens_per_vbyte, outputs})
);

expectType<void>()(
  createFundedPsbt({lnd, fee_mtokens_per_vbyte}, (error, result) => {
    expectType<CreateFundedPsbtResult>()(result);
  })
);
expectType<void>()(
  createFundedPsbt({lnd, fee_tokens_per_vbyte}, (error, result) => {
    expectType<CreateFundedPsbtResult>()(result);
  })
);
