import * as events from 'events';
import type {SetOptional} from 'type-fest';
import {expectType} from '../expect';
import {AuthenticatedLnd} from '../../lnd_grpc';
import {
  SubscribeToPayViaDetailsArgs,
  subscribeToPayViaDetails,
} from '../../lnd_methods';
import type {
  SubscribeToPayOptionsArgs,
  SubscribeToPayWithDestinationArgs,
} from '../../lnd_methods/offchain/subscribe_to_pay';
import type {AuthenticatedLightningArgs} from '../../typescript';

type ReferenceArgs = AuthenticatedLightningArgs<
  SetOptional<SubscribeToPayWithDestinationArgs, 'id'> &
    SubscribeToPayOptionsArgs
>;

declare const actualArgs: SubscribeToPayViaDetailsArgs;
declare const referenceArgs: ReferenceArgs;

actualArgs satisfies ReferenceArgs;
referenceArgs satisfies SubscribeToPayViaDetailsArgs;

const lnd = {} as AuthenticatedLnd;
const destination = 'destination';
const outgoing_channels = ['0x0x1', '0x0x2'];

// @ts-expect-error
subscribeToPayViaDetails();
// @ts-expect-error
subscribeToPayViaDetails({});
// @ts-expect-error
subscribeToPayViaDetails({lnd});
// @ts-expect-error
subscribeToPayViaDetails({destination});
// @ts-expect-error
subscribeToPayViaDetails({lnd, destination, outgoing_channels: '0x0x1'});

expectType<events.EventEmitter>()(subscribeToPayViaDetails({lnd, destination}));
expectType<events.EventEmitter>()(
  subscribeToPayViaDetails({lnd, destination, outgoing_channels})
);
