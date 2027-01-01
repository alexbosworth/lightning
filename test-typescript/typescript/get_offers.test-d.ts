import {expectType} from '../expect';
import {getOffers as getOffersFromRoot} from '../..';
import {AuthenticatedLnd} from '../../lnd_grpc';
import {getOffers, GetOffersResult} from '../../lnd_methods';

const lnd = {} as AuthenticatedLnd;
const limit = 100;
const token = 'token';

expectType<typeof getOffers>()(getOffersFromRoot);

// @ts-expect-error
getOffers();
// @ts-expect-error
getOffers({});
// @ts-expect-error
getOffers({lnd, limit, token});
// @ts-expect-error
getOffers({lnd, limit: '100'});

expectType<GetOffersResult>()(await getOffers({lnd}));
expectType<GetOffersResult>()(await getOffers({lnd, limit}));
expectType<GetOffersResult>()(await getOffers({lnd, token}));

const {next, offers} = await getOffers({lnd});

const [offer] = offers;

expectType<string | undefined>()(next);
expectType<string>()(offer.created_at);
expectType<string>()(offer.id);
expectType<number>()(offer.index);
expectType<boolean>()(offer.is_disabled);
expectType<string>()(offer.offer);

expectType<void>()(
  getOffers({lnd}, (error, result) => {
    expectType<GetOffersResult>()(result);
  })
);
expectType<void>()(
  getOffers({lnd, limit}, (error, result) => {
    expectType<GetOffersResult>()(result);
  })
);
expectType<void>()(
  getOffers({lnd, token}, (error, result) => {
    expectType<GetOffersResult>()(result);
  })
);
