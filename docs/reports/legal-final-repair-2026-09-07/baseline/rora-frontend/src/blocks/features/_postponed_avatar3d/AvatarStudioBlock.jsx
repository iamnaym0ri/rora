import { useEffect, useMemo, useState } from "react";
import AvatarCanvas from "./AvatarCanvas.jsx";
import { loadAvatarCatalog } from "./catalog.js";

export default function AvatarStudioBlock() {
  const [catalog, setCatalog] = useState(null);

  const [baseId, setBaseId] = useState("male");
  const [hairId, setHairId] = useState(null);

  useEffect(() => {
    loadAvatarCatalog()
      .then((c) => {
        setCatalog(c);
        if (c?.hair?.length) setHairId(c.hair[0].id);
      })
      .catch((e) => console.error("[avatar3d] catalog load failed", e));
  }, []);

  const baseUrl = useMemo(() => {
    const fallback =
      baseId === "female"
        ? "/avatars/bases/base_female_N.vrm"
        : "/avatars/bases/base_male_N.vrm";

    if (!catalog) return fallback;
    return catalog.bases.find((b) => b.id === baseId)?.url ?? fallback;
  }, [catalog, baseId]);

  const equippedItems = useMemo(() => {
    if (!catalog) return [];
    const hair = hairId ? catalog.hair.find((h) => h.id === hairId) : null;
    return hair ? [hair] : [];
  }, [catalog, hairId]);

  return (
    <div style={{ width: "100%", height: "100%", minHeight: 0 }}>
      <div style={{ padding: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button onClick={() => setBaseId("male")}>Male</button>
        <button onClick={() => setBaseId("female")}>Female</button>

        {catalog?.hair?.map((h) => (
          <button key={h.id} onClick={() => setHairId(h.id)}>
            {h.label}
          </button>
        ))}

        <button onClick={() => setHairId(null)}>No Hair</button>
      </div>

      <div style={{ width: "100%", height: "100%", minHeight: 0 }}>
        {baseUrl ? <AvatarCanvas baseUrl={baseUrl} equippedItems={equippedItems} /> : null}
      </div>
    </div>
  );
}
