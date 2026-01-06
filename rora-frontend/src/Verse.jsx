import blockPayload from "./blocks/blockPayload.js";
import BlockShell from "./blocks/blockShell.jsx";
import { useVerse } from "./verseContext.js";
import { GridLayout, ChatLayout, PanelLayout, FreeformLayout, StackLayout, MasonryLayout } from "./layout.jsx";

export default function Verse({ payload }) {
  const { userSubAccount } = useVerse();

  const { layout, features, regions } = payload;

  // creates region buckets to hold blocks
  const regionBuckets = {};

  // initializes all declared regions
  Object.keys(regions || {}).forEach(region => {
    regionBuckets[region] = [];
  });

  if (!regionBuckets.center) {
    regionBuckets.center = [];
  }

  (features || [])
  .slice() // avoids mutating original array
  .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  .forEach((feature, index) => {
    const Block = blockPayload[feature.type];
    if (!Block) {
      console.warn(`Unknown block type: ${feature.type}`);
      return;
    }

    const region = feature.region || "center";
    if (!regionBuckets[region]) {
      console.warn(
        `Feature "${feature.type}" targets unknown region "${region}"`
      );
      return;
    }

    regionBuckets[region].push(
      <BlockShell
        key={`${feature.type}-${index}`}
        title={feature?.props?.ui?.title}
        chrome={feature?.props?.ui?.chrome || "card"}
        join={feature?.props?.ui?.join || "none"}
        pad={feature?.props?.ui?.pad || "md"}
        className={`block-${feature.type}`}
      >
        <Block
          verseId={payload.id}
          userSubAccount={userSubAccount}
          {...feature.props}
        />
      </BlockShell>
    );

  });

  const layoutType = layout?.type || "grid";

  function renderLayout() {
    switch (layoutType) {
      case "stack":
        return <StackLayout regions={regionBuckets} layout={layout} />;
      case "panel":
        return <PanelLayout regions={regionBuckets} layout={layout} />;
      case "chat":
        return <ChatLayout regions={regionBuckets} layout={layout} />;
      case "freeform":
        return <FreeformLayout regions={regionBuckets} />;
      case "masonry":
        return < MasonryLayout regions={regionBuckets} layout={layout} />
      case "grid":
      default:
        return <GridLayout regions={regionBuckets} layout={layout} />;
    }

  }

  return (
    <>
     <div className="verse-surface">
        {renderLayout()}
     </div>
    </>
  );
}
