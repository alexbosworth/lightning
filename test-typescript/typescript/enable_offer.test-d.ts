import {expectType} from '../expect';
import {enableOffer as enableOfferFromRoot} from '../..';
import {AuthenticatedLnd} from '../../lnd_grpc';
import {enableOffer} from '../../lnd_methods';

const lnd = {} as AuthenticatedLnd;
const id = '00';

expectType<typeof enableOffer>()(enableOfferFromRoot);

// @ts-expect-error
enableOffer();
// @ts-expect-error
enableOffer({});
// @ts-expect-error
enableOffer({id});
// @ts-expect-error
enableOffer({lnd});
// @ts-expect-error
enableOffer({lnd, id: Buffer.alloc(32)});

expectType<void>()(await enableOffer({lnd, id}));
expectType<void>()(enableOffer({lnd, id}, error => {}));
