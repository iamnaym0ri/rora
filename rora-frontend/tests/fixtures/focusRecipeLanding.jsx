import React, { useRef } from 'react';
import { useLocation, useParams } from 'react-router';
import useFocusLinkLanding from '../../src/platform/useFocusLinkLanding.js';
import ReaderView from '../../src/blocks/features/reader/ReaderView.jsx';
import ShowcaseWorkView from '../../src/blocks/features/showcase/ShowcaseWorkView.jsx';
import AtlasEntryLedger from '../../src/blocks/features/collection-atlas/AtlasEntryLedger.jsx';
import DiscoveryLoopDetail from '../../src/blocks/features/discovery-loop/DiscoveryLoopDetail.jsx';
import '../../src/verse-reader.css';
import '../../src/verse-showcase.css';
import '../../src/verse-collection-atlas.css';
import '../../src/verse-discovery-loop.css';

// Actual recipe views with synthetic props. Parent routing/authorization is
// deliberately not simulated here; the full VerseNav cases cover that wiring.
export default function FocusRecipeLanding() {
  const root = useRef(null), location = useLocation(), { recipe } = useParams();
  useFocusLinkLanding(root, { ...location, pathname: location.pathname.replace('/landing/', '/verse/') });
  const selected = /focusPostId|postId|work/.test(location.search);
  const work = { id: 9001, title: '[sweep-test] local recipe focus', abstract: 'Local fixture',
    body: 'Benign fixture text.', statement: 'Local fixture', tags: [], artist: {}, resourceIds: [] };
  return <div ref={root}>
    <div style={{ height: 1000 }}>Existing page panels</div>
    <div data-fixture-scroll style={{ height: 700, overflowY: 'auto', scrollBehavior: 'smooth' }}>
      <div style={{ height: 1000 }}>Existing recipe panels</div>
      {selected && <div className={{ reader: 'rd', showcase: 'sw', atlas: 'ca', discovery: 'dl' }[recipe]}>
        {recipe === 'reader' && <ReaderView work={work} />}
        {recipe === 'showcase' && <ShowcaseWorkView work={work} phone />}
        {recipe === 'atlas' && <AtlasEntryLedger entry={{ ...work, kind: 'note', note: 'Local fixture', resourceCount: 0 }} />}
        {recipe === 'discovery' && <DiscoveryLoopDetail signal={{ ...work, caption: 'Local fixture', interestTags: [], moodTags: [] }} />}
      </div>}
      <div style={{ height: 1000 }} />
    </div>
    <div style={{ height: 1000 }} />
  </div>;
}
