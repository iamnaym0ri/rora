import { useMemo } from "react";
import { useLoader, useFrame } from "@react-three/fiber";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin } from "@pixiv/three-vrm";
import EquippedSlotItem from "./EquippedSlotItem.jsx";

export default function VrmAvatarModel({
  url,
  equippedItems = [], // <- array now
  scale = 1,
  position = [0, -0.25, 0],
}) {
  const gltf = useLoader(
    GLTFLoader,
    url,
    (loader) => loader.register((parser) => new VRMLoaderPlugin(parser))
  );

  const vrm = useMemo(() => gltf?.userData?.vrm ?? null, [gltf]);

  useFrame((_, delta) => {
    if (vrm) vrm.update(delta);
  });

  if (!vrm) return null;

  return (
    <group position={position} scale={scale}>
      <primitive object={vrm.scene} dispose={null} />

      {equippedItems.map((it) => (
        <EquippedSlotItem key={`${it.slot || "item"}:${it.id}`} baseVrm={vrm} item={it} />
      ))}
    </group>
  );
}
