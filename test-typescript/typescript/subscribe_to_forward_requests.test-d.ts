import * as events from 'events';
import {expectType} from '../expect';
import {AuthenticatedLnd} from '../../lnd_grpc';
import {
  subscribeToForwardRequests,
  SubscribeToForwardRequestsForwardRequestEvent,
  SubscribeToForwardRequestsSubscription,
} from '../../lnd_methods';

const lnd = {} as AuthenticatedLnd;

// @ts-expect-error
subscribeToForwardRequests();
// @ts-expect-error
subscribeToForwardRequests({});

const sub = subscribeToForwardRequests({lnd});
const emitter: events.EventEmitter = sub;

expectType<SubscribeToForwardRequestsSubscription>()(sub);
expectType<void>()(sub.cancel());
expectType<events.EventEmitter>()(emitter);

const request = {} as SubscribeToForwardRequestsForwardRequestEvent;

expectType<Promise<void>>()(request.accept());
expectType<Promise<void>>()(request.reject());
expectType<Promise<void>>()(request.reject({failure_authentication: ['00']}));
expectType<Promise<void>>()(
  request.reject({failure_authentication: ['00'], failure_height: 800000})
);
expectType<Promise<void>>()(
  request.reject({
    failure_authentication: ['00'],
    failure_reason: 'mpp_timeout',
  })
);
expectType<Promise<void>>()(
  request.reject({failure_reason: 'invalid_onion_hmac'})
);
expectType<Promise<void>>()(request.settle({secret: '00'}));

// @ts-expect-error
request.reject({failure_authentication: '00'});
// @ts-expect-error
request.reject({failure_height: '800000'});
// @ts-expect-error
request.reject({failure_reason: 'channel_disabled'});
// @ts-expect-error
request.onion_key;
