import {expectType} from '../expect';
import {disableOffer as disableOfferFromRoot} from '../..';
import {AuthenticatedLnd} from '../../lnd_grpc';
import {disableOffer} from '../../lnd_methods';

const lnd = {} as AuthenticatedLnd;
const id = '00';

expectType<typeof disableOffer>()(disableOfferFromRoot);

// @ts-expect-error
disableOffer();
// @ts-expect-error
disableOffer({});
// @ts-expect-error
disableOffer({id});
// @ts-expect-error
disableOffer({lnd});
// @ts-expect-error
disableOffer({lnd, id: Buffer.alloc(32)});

expectType<void>()(await disableOffer({lnd, id}));
expectType<void>()(disableOffer({lnd, id}, error => {}));
