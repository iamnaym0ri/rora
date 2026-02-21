import { useEffect, useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMHumanBoneName } from "@pixiv/three-vrm";
import * as THREE from "three";
import { getEyeDistance } from "./rig.js";

function getVrmFromGltf(gltf) {
  return gltf?.userData?.vrm ?? null;
}

function degToRad([x, y, z]) {
  const d2r = Math.PI / 180;
  return [x * d2r, y * d2r, z * d2r];
}

function isHairish(mesh) {
  const n = (mesh.name || "").toLowerCase();
  const mn = Array.isArray(mesh.material)
    ? mesh.material.map((m) => (m?.name || "").toLowerCase()).join(" ")
    : (mesh.material?.name || "").toLowerCase();

  const hay = `${n} ${mn}`;

  const include =
    hay.includes("hair") ||
    hay.includes("bang") ||
    hay.includes("fringe") ||
    hay.includes("tail") ||
    hay.includes("ahoge") ||
    hay.includes("ear") ||
    hay.includes("neko");

  const exclude =
    hay.includes("body") ||
    hay.includes("skin") ||
    hay.includes("face") ||
    hay.includes("shirt") ||
    hay.includes("hood") ||
    hay.includes("dress") ||
    hay.includes("skirt") ||
    hay.includes("pants") ||
    hay.includes("shoe") ||
    hay.includes("sock");

  return include && !exclude;
}

export default function HairVrmAvatar({ baseVrm, item }) {
  const gltf = useLoader(
    GLTFLoader,
    item.url,
    (loader) => loader.register((parser) => new VRMLoaderPlugin(parser))
  );

  const hairVrm = useMemo(() => getVrmFromGltf(gltf), [gltf]);

  useEffect(() => {
    if (!baseVrm || !hairVrm || !item) return;

    const baseHead = baseVrm.humanoid?.getRawBoneNode(VRMHumanBoneName.Head);
    const hairHead = hairVrm.humanoid?.getRawBoneNode(VRMHumanBoneName.Head);
    if (!baseHead || !hairHead) return;

    const hairRoot = hairVrm.scene;

    // Hide everything except hair-ish meshes
    hairRoot.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.visible = isHairish(o);
        o.frustumCulled = false;
      }
    });

    // Compute eye distances BEFORE parenting (keeps them in hair’s own space)
    const baseEye = getEyeDistance(baseVrm);
    const hairEye = getEyeDistance(hairVrm);

    // Build wrapper groups (NOT parented yet)
    const tune = new THREE.Group();
    tune.name = `equipped_hair_${item.id}_tune`;

    const aligned = new THREE.Group();
    aligned.name = `equipped_hair_${item.id}_aligned`;

    // Move hairRoot under aligned/tune (still not parented to base)
    aligned.add(hairRoot);
    tune.add(aligned);

    // Update matrices in this isolated space (aligned has identity parent right now)
    tune.updateWorldMatrix(true, true);
    hairRoot.updateWorldMatrix(true, true);
    hairHead.updateWorldMatrix(true, true);

    // Align: make hairHead land at (0,0,0) in aligned space
    const inv = new THREE.Matrix4().copy(hairHead.matrixWorld).invert();
    aligned.applyMatrix4(inv);

    // Auto-scale to match base head size
    if (baseEye && hairEye) {
      tune.scale.setScalar(baseEye / hairEye);
    }

    // Optional tiny per-item adjustments (catalog-driven)
    const [ox, oy, oz] = item.offset ?? [0, 0, 0];
    tune.position.set(ox, oy, oz);

    const [rx, ry, rz] = degToRad(item.rotDeg ?? [0, 0, 0]);
    tune.rotation.set(rx, ry, rz);

    // NOW parent to base head (after alignment is baked)
    baseHead.add(tune);

    return () => {
      baseHead.remove(tune);
      aligned.remove(hairRoot);
      hairVrm.scene.add(hairRoot);
    };
  }, [baseVrm, hairVrm, item]);

  return null;
}
