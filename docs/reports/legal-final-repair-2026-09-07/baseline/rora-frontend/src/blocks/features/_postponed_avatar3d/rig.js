import { VRMHumanBoneName } from "@pixiv/three-vrm";
import * as THREE from "three";

export function getRawBone(vrm, boneName) {
  return vrm?.humanoid?.getRawBoneNode(boneName) ?? null;
}

export function getEyeDistance(vrm) {
  const l = getRawBone(vrm, VRMHumanBoneName.LeftEye);
  const r = getRawBone(vrm, VRMHumanBoneName.RightEye);
  if (!l || !r) return null;

  const lp = new THREE.Vector3();
  const rp = new THREE.Vector3();
  l.getWorldPosition(lp);
  r.getWorldPosition(rp);
  return lp.distanceTo(rp);
}
