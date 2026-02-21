import { useEffect, useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as THREE from "three";
import { getRawBone, getEyeDistance } from "./rig.js";
import { toHumanBone } from "./boneMap.js";

function degToRad([x, y, z]) {
  const d2r = Math.PI / 180;
  return [x * d2r, y * d2r, z * d2r];
}

export default function WearableGlbItem({ baseVrm, item }) {
  const gltf = useLoader(GLTFLoader, item.url);

  // clone per component instance (safe for non-skinned meshes)
  const wearableRoot = useMemo(() => gltf?.scene?.clone(true), [gltf]);

  useEffect(() => {
    if (!baseVrm || !item || !wearableRoot) return;

    const bone = toHumanBone(item.attachBone);
    const anchor = getRawBone(baseVrm, bone);
    if (!anchor) return;

    const group = new THREE.Group();
    group.name = `wearable_${item.slot || "item"}_${item.id}`;
    group.add(wearableRoot);

    const baseEye = getEyeDistance(baseVrm);
    const refEye = item.refEyeDist ?? null;
    if (baseEye && refEye) group.scale.setScalar(baseEye / refEye);

    const [ox, oy, oz] = item.offset ?? [0, 0, 0];
    group.position.set(ox, oy, oz);

    const [rx, ry, rz] = degToRad(item.rotDeg ?? [0, 0, 0]);
    group.rotation.set(rx, ry, rz);

    group.traverse((o) => (o.frustumCulled = false));

    anchor.add(group);
    return () => anchor.remove(group);
  }, [baseVrm, item, wearableRoot]);

  return null;
}
