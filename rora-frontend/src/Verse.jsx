import blockPayload from "./blocks/blockPayload.js";
import BlockShell from "./blocks/blockShell.jsx";
import { useVerse } from "./verseContext.js";
import { GridLayout, ChatLayout, PanelLayout, FreeformLayout, StackLayout, MasonryLayout } from "./layout.jsx";

export default function Verse({ payload }) {
  const { routeState, emitIntent } = useVerse();

  const { layout, features, regions } = payload;

  // creates region buckets to hold blocks
  const regionBuckets = {};

  // initializes all declared regions
  Object.keys(regions || {}).forEach(region => {
    regionBuckets[region] = [];
  });

  //Just a precaution :)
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
          {...feature.props}
        />
      </BlockShell>
    );

  });

  // ---- GENERIC REGION OVERRIDES (data-driven) ----
  const overrides =
    routeState?.regionOverride && typeof routeState.regionOverride === "object"
      ? routeState.regionOverride
      : 
      {}
    ;

  console.log("regionOverride:", routeState?.regionOverride);

  Object.entries(overrides).forEach(([regionKey, ov]) => {
    if (!regionBuckets[regionKey]) return;

    const type = ov?.type;
    if(!type) return;

    const Block = blockPayload?.[type];
    if (!Block) {
      console.warn("Unknown override block type:", ov?.type);
      return;
    }

    const shell = ov?.shell || {};
    const props = ov?.props || {};

    regionBuckets[regionKey] = [
      <BlockShell
        key={`override-${regionKey}-${type || ov.key}`}
        title={shell.title}
        chrome={shell.chrome || "card"}
        join={shell.join || "none"}
        pad={shell.pad || "md"}
        className={`block-${type}`}
      >
        <Block verseId={payload.id} {...props} />
      </BlockShell>
    ];
  });

    // ---- GENERIC OVERLAY OVERRIDE (data-driven) ----
  const overlay = routeState?.overlayOverride || null;

  let OverlayNode = null;
  if (overlay?.type) {
    const OverlayBlock = blockPayload?.[overlay.type];

    if (!OverlayBlock) {
      console.warn("Unknown overlay block type:", overlay.type);
    } else {
      const shell = overlay.shell || {};
      const props = overlay.props || {};

      OverlayNode = (
        <div className="v-overlay-root" role="dialog" aria-modal="true">
          <div className="v-overlay-backdrop" onClick={() => emitIntent({ type: "CLOSE_OVERLAY", from: "OverlayRoot" })} />
          <div
            className="v-overlay-panel"
            style={{
              width: shell.width || "560px",
              maxWidth: shell.maxWidth || "92vw",
              height: shell.height || "90vh",
              maxHeight: shell.maxHeight || "100vh",
            }}
          >
            <OverlayBlock
              verseId={payload.id}
              {...props}
            />
          </div>
        </div>
      );
    }
  }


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
     {OverlayNode}

     <div className="verse-surface">
        {renderLayout()}
     </div>
    </>
  );
}
