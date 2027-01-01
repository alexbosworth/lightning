import {expectType} from '../expect';
import {decodeOffer as decodeOfferFromRoot} from '../..';
import {AuthenticatedLnd} from '../../lnd_grpc';
import {decodeOffer, DecodeOfferResult} from '../../lnd_methods';

const lnd = {} as AuthenticatedLnd;
const offer = 'offer';

expectType<typeof decodeOffer>()(decodeOfferFromRoot);

// @ts-expect-error
decodeOffer();
// @ts-expect-error
decodeOffer({});
// @ts-expect-error
decodeOffer({lnd});
// @ts-expect-error
decodeOffer({offer});
// @ts-expect-error
decodeOffer({lnd, offer: Buffer.alloc(1)});

const details = await decodeOffer({lnd, offer});

expectType<DecodeOfferResult>()(details);
expectType<string[]>()(details.chains);
expectType<string>()(details.id);
expectType<number | undefined>()(details.max_quantity);
expectType<string | undefined>()(details.mtokens);

details.features.forEach(feature => {
  expectType<string | undefined>()(feature.type);
});

details.paths?.forEach(path => {
  expectType<string | undefined>()(path.introduction_edge);
  expectType<string | undefined>()(path.introduction_node);
  expectType<{encrypted_data: string; relay_key: string}[]>()(path.hops);
});

expectType<void>()(
  decodeOffer({lnd, offer}, (error, result) => {
    expectType<DecodeOfferResult>()(result);
  })
);
