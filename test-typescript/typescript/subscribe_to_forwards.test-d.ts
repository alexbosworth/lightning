import * as events from 'events';
import {expectType} from '../expect';
import {AuthenticatedLnd} from '../../lnd_grpc';
import {subscribeToForwards} from '../../lnd_methods';
import {SubscribeToForwardsResolvedEvent} from '../../lnd_methods';

const lnd = {} as AuthenticatedLnd;

// @ts-expect-error
subscribeToForwards();
// @ts-expect-error
subscribeToForwards({});

expectType<events.EventEmitter>()(subscribeToForwards({lnd}));

const resolved = {} as SubscribeToForwardsResolvedEvent;

expectType<string>()(resolved.at);
expectType<string>()(resolved.in_channel);
expectType<number>()(resolved.in_payment);
expectType<boolean>()(resolved.is_onchain);
expectType<boolean>()(resolved.is_settled);
