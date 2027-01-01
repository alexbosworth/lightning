import {expectType} from '../expect';
import {createOffer as createOfferFromRoot} from '../..';
import {AuthenticatedLnd} from '../../lnd_grpc';
import {
  createOffer,
  CreateOfferArgs,
  CreateOfferResult,
} from '../../lnd_methods';

const lnd = {} as AuthenticatedLnd;
const withOptions: CreateOfferArgs = {
  lnd,
  blinded_path_avoid: ['publickey'],
  blinded_path_hops: 2,
  blinded_path_min_real_hops: 1,
  blinded_paths_max: 3,
  description: 'description',
  expires_at: new Date().toISOString(),
  is_public_key_revealed: false,
  max_quantity: 1,
  mtokens: '1000',
  tokens: 1,
};

expectType<typeof createOffer>()(createOfferFromRoot);

// @ts-expect-error
createOffer();
// @ts-expect-error
createOffer({});
// @ts-expect-error
createOffer({lnd, blinded_path_avoid: 'publickey'});
// @ts-expect-error
createOffer({lnd, expires_at: new Date()});
// @ts-expect-error
createOffer({lnd, max_quantity: '1'});
// @ts-expect-error
createOffer({lnd, mtokens: 1000});
// @ts-expect-error
createOffer({lnd, tokens: '1'});

expectType<CreateOfferResult>()(await createOffer({lnd}));
expectType<CreateOfferResult>()(await createOffer(withOptions));
expectType<string>()((await createOffer({lnd})).id);
expectType<string>()((await createOffer({lnd})).offer);

expectType<void>()(
  createOffer({lnd}, (error, result) => {
    expectType<CreateOfferResult>()(result);
  })
);
expectType<void>()(
  createOffer(withOptions, (error, result) => {
    expectType<CreateOfferResult>()(result);
  })
);
