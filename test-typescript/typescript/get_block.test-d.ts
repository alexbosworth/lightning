import type {MergeExclusive} from 'type-fest';
import {expectType} from '../expect';
import {getBlock, GetBlockArgs, GetBlockResult} from '../../lnd_methods';
import {AuthenticatedLnd} from '../../lnd_grpc';
import type {AuthenticatedLightningArgs} from '../../typescript';

type ReferenceArgs = AuthenticatedLightningArgs<
  MergeExclusive<{height: number}, {id: string}>
>;

declare const actualArgs: GetBlockArgs;
declare const referenceArgs: ReferenceArgs;

actualArgs satisfies ReferenceArgs;
referenceArgs satisfies GetBlockArgs;

const lnd = {} as AuthenticatedLnd;
const height = 0;
const id = 'id';

// @ts-expect-error
getBlock();
// @ts-expect-error
getBlock({});
// @ts-expect-error
getBlock({lnd});
// @ts-expect-error
getBlock({lnd, height, id});

expectType<GetBlockResult>()(await getBlock({lnd, height}));
expectType<GetBlockResult>()(await getBlock({lnd, id}));

expectType<void>()(
  getBlock({lnd, height}, (error, result) => {
    expectType<GetBlockResult>()(result);
  })
);
expectType<void>()(
  getBlock({lnd, id}, (error, result) => {
    expectType<GetBlockResult>()(result);
  })
);
