import test from 'node:test';
import assert from 'node:assert/strict';
import { makeChannelHubContractSnapshot } from '../src/designStudio/core/recipes/channelHub/channelHubShapeContract.mjs';
import { makeChannelHubContractV2Snapshot } from '../src/designStudio/core/recipes/channelHub/channelHubShapeContractV2.mjs';
import { isExactDesignStudioDescriptor, createDesignStudioRuntimeLaunch, isLegacyChannelHubDesignRetired } from '../src/main/utils/channelHubDesignAuthority.js';

for (const [version, contract] of [['V1', makeChannelHubContractSnapshot()], ['V2', makeChannelHubContractV2Snapshot()]]) {
  test(`${version} exact registered Channel Hub binding launches and retires only its legacy controls`, () => {
    const binding = Object.fromEntries(['archetypeKey','recipeKey','recipeVersion','contractSchemaVersion','presentationCapabilityVersion','contractHash'].map(key => [key, contract.identity[key]]));
    const descriptor = { status: 'available', owner: 'design_studio', intent: { type: 'OPEN_DESIGN_STUDIO', verseId: 9011 }, binding };
    assert.equal(isExactDesignStudioDescriptor(descriptor, 9011), true);
    assert.ok(createDesignStudioRuntimeLaunch({ descriptor, commandDescriptor: descriptor, verseId: 9011 }));
    assert.equal(isLegacyChannelHubDesignRetired({ recipeKey: 'channel_hub', descriptor, verseId: 9011 }), true);
    assert.equal(isExactDesignStudioDescriptor(descriptor, 9012), false);
    assert.equal(isExactDesignStudioDescriptor({ ...descriptor, binding: { ...binding, contractHash: 'sha256:unknown' } }, 9011), false);
    assert.equal(isLegacyChannelHubDesignRetired({ recipeKey: 'channel_hub', descriptor: null, verseId: 9011 }), false);
  });
}
