const EventEmitter = require('node:events');
const {rejects} = require('node:assert').strict;
const {strictEqual} = require('node:assert').strict;
const test = require('node:test');

const {openChannels} = require('./../../../lnd_methods');

const emitter = new EventEmitter();
const nodeKey1 = Buffer.alloc(33).toString('hex');
const nodeKey2 = Buffer.alloc(33, 2).toString('hex');

const makeChannels = ({}) => {
  return [{
    capacity: 1,
    partner_public_key: Buffer.alloc(33).toString('hex'),
  }];
};

const makeLnd = ({data, error}) => {
  return {
    default: {
      fundingStateStep: ({}, cbk) => cbk(),
      openChannel: ({}) => {
        const eventEmitter = new EventEmitter();

        if (!!error) {
          process.nextTick(() => eventEmitter.emit('error', error));
        } else if (data !== undefined) {
          process.nextTick(() => eventEmitter.emit('data', data));
        } else {
          process.nextTick(() => {
            eventEmitter.emit('data', {});

            eventEmitter.emit('data', {
              psbt_fund: {
                funding_address: 'funding_address',
                funding_amount: '1',
              },
              update: 'psbt_fund',
            });

            // Emit twice to make sure that cbk isn't called twice
            eventEmitter.emit('data', {
              psbt_fund: {
                funding_address: 'funding_address',
                funding_amount: '1',
              },
              update: 'psbt_fund',
            });
          });
        }

        return eventEmitter;
      },
    },
  };
};

// The open request fails with the commitment settings it was sent
const makeEchoLnd = ({}) => {
  return {
    default: {
      fundingStateStep: ({}, cbk) => cbk(),
      openChannel: req => {
        const eventEmitter = new EventEmitter();

        process.nextTick(() => eventEmitter.emit('error', {
          commitment_type: req.commitment_type,
          scid_alias: req.scid_alias,
          zero_conf: req.zero_conf,
        }));

        return eventEmitter;
      },
    },
  };
};

const tests = [
  {
    args: {},
    description: 'An array of channels to open is expected',
    error: [400, 'ExpectedChannelsToOpenChannels'],
  },
  {
    args: {channels: [null]},
    description: 'Channel details must be provided',
    error: [400, 'ExpectedChannelDetailsToOpenChannels'],
  },
  {
    args: {channels: [{}]},
    description: 'Channel capacity must be specified',
    error: [400, 'ExpectedCapacityOfChannelsToOpenChannels'],
  },
  {
    args: {channels: [{capacity: 1}]},
    description: 'Channel partner public keys must be specified',
    error: [400, 'ExpectedPeerPublicKeyToOpenChannels'],
  },
  {
    args: {
      channels: [{
        capacity: 1,
        partner_public_key: Buffer.alloc(33).toString('hex'),
      }],
    },
    description: 'LND is required to open channels',
    error: [400, 'ExpectedAuthenticatedLndToOpenChannels'],
  },
  {
    args: {
      channels: [{
        capacity: '1000000.50',
        partner_public_key: nodeKey1,
      }],
      lnd: makeLnd({}),
    },
    description: 'Channel capacity must be valid',
    error: [400, 'ExpectedValidCapacityToOpenChannels'],
  },
  {
    args: {
      channels: [{
        capacity: 1,
        give_tokens: '1000.5000',
        partner_public_key: nodeKey1,
      }],
      lnd: makeLnd({}),
    },
    description: 'A gift amount must be valid',
    error: [400, 'ExpectedValidGiveTokensToOpenChannels'],
  },
  {
    args: {
      channels: [{
        base_fee_mtokens: '1000.5000',
        capacity: 1,
        partner_public_key: nodeKey1,
      }],
      lnd: makeLnd({}),
    },
    description: 'A base fee must be valid',
    error: [400, 'ExpectedValidBaseFeesToOpenChannels'],
  },
  {
    args: {
      channels: [{
        capacity: 1,
        fee_rate: '250.12345678',
        partner_public_key: nodeKey1,
      }],
      lnd: makeLnd({}),
    },
    description: 'A fee rate must be valid',
    error: [400, 'ExpectedValidFeeRatesToOpenChannels'],
  },
  {
    args: {
      channels: [{
        capacity: 1,
        min_htlc_mtokens: '1000.5000',
        partner_public_key: nodeKey1,
      }],
      lnd: makeLnd({}),
    },
    description: 'A minimum HTLC size must be valid',
    error: [400, 'ExpectedValidMinHtlcsToOpenChannels'],
  },
  {
    args: {channels: makeChannels({}), lnd: makeLnd({error: 'err'})},
    description: 'Random error returns an error',
    error: [503, 'UnexpectedErrorOpeningChannels', {err: 'err'}],
  },
  {
    args: {channels: makeChannels({}), lnd: makeLnd({data: null})},
    description: 'Data is expected in data event',
    error: [503, 'ExpectedDataEventWhenOpeningChannels'],
  },
  {
    args: {
      channels: makeChannels({}),
      lnd: makeLnd({data: {update: 'psbt_fund'}}),
    },
    description: 'PSBT fund is expected in data event',
    error: [503, 'ExpectedPsbtFundInOpenChannelResponse'],
  },
  {
    args: {
      channels: makeChannels({}),
      lnd: makeLnd({data: {psbt_fund: {}, update: 'psbt_fund'}}),
    },
    description: 'PSBT fund address is expected in data event',
    error: [503, 'ExpectedFundAddressInOpenChannelResponse'],
  },
  {
    args: {
      channels: makeChannels({}),
      lnd: makeLnd({
        data: {
          psbt_fund: {funding_address: 'funding_address'},
          update: 'psbt_fund',
        },
      }),
    },
    description: 'PSBT fund amount is expected in data event',
    error: [503, 'ExpectedFundAmountInOpenChannelResponse'],
  },
  {
    args: {channels: makeChannels({}), lnd: makeLnd({})},
    description: 'Channels are pending',
    expected: {pending: {address: 'funding_address', tokens: 1}},
  },
  {
    args: {
      channels: [
        {capacity: 1, partner_public_key: nodeKey1},
        {
          capacity: 2,
          is_allowing_minimal_reserve: true,
          partner_public_key: nodeKey2,
        },
      ],
      lnd: {
        default: {
          fundingStateStep: ({}, cbk) => cbk(),
          openChannel: args => {
            const eventEmitter = new EventEmitter();

            const key = args.node_pubkey.toString('hex');

            if (key === nodeKey1 && !args.funding_shim.psbt_shim.no_publish) {
              throw new Error('ExpectedFirstKeyIsNoPublish');
            }

            if (key === nodeKey2 && !!args.funding_shim.psbt_shim.no_publish) {
              throw new Error('TheSecondChannelShouldPublish');
            }

            process.nextTick(() => {
              eventEmitter.emit('data', {});

              eventEmitter.emit('data', {
                psbt_fund: {
                  funding_address: 'funding_address',
                  funding_amount: '1',
                },
                update: 'psbt_fund',
              });

              // Emit twice to make sure that cbk isn't called twice
              eventEmitter.emit('data', {
                psbt_fund: {
                  funding_address: 'funding_address',
                  funding_amount: '1',
                },
                update: 'psbt_fund',
              });
            });

            return eventEmitter;
          },
        },
      },
    },
    description: 'Multiple channels are pending',
    expected: {pending: {address: 'funding_address', tokens: 1}},
  },
  {
    args: {
      channels: [{
        capacity: 1,
        is_private: true,
        is_trusted_funding: true,
        partner_public_key: nodeKey1,
      }],
      lnd: makeEchoLnd({}),
    },
    description: 'A trusted funding channel is an anchors zero conf channel',
    error: [
      503,
      'UnexpectedErrorOpeningChannels',
      {err: {commitment_type: 'ANCHORS', scid_alias: true, zero_conf: true}},
    ],
  },
  {
    args: {
      channels: [{
        capacity: 1,
        is_simplified_taproot: true,
        partner_public_key: nodeKey1,
      }],
      lnd: makeEchoLnd({}),
    },
    description: 'A simplified taproot channel is opened',
    error: [
      503,
      'UnexpectedErrorOpeningChannels',
      {
        err: {
          commitment_type: 'SIMPLE_TAPROOT',
          scid_alias: undefined,
          zero_conf: undefined,
        },
      },
    ],
  },
  {
    args: {
      channels: [{
        capacity: 1,
        is_standard_taproot: true,
        partner_public_key: nodeKey1,
      }],
      lnd: makeEchoLnd({}),
    },
    description: 'A standard taproot channel is opened',
    error: [
      503,
      'UnexpectedErrorOpeningChannels',
      {
        err: {
          commitment_type: 'TAPROOT',
          scid_alias: undefined,
          zero_conf: undefined,
        },
      },
    ],
  },
];

tests.forEach(({args, description, error, expected}) => {
  return test(description, async () => {
    if (!!error) {
      await rejects(openChannels(args), error, 'Got error');
    } else {
      const {pending} = await openChannels(args);

      const [channel] = pending;

      strictEqual(channel.address, expected.pending.address, 'Got fund addr');
      strictEqual(channel.id.length, 64, 'Got expected pending id');
      strictEqual(channel.tokens, expected.pending.tokens, 'Got tokens');
    }

    return;
  });
});
