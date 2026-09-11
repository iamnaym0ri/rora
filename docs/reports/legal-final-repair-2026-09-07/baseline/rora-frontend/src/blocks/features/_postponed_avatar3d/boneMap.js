import { VRMHumanBoneName } from "@pixiv/three-vrm";

export function toHumanBone(attachBone) {
  const k = (attachBone || "").toLowerCase();

  if (k === "head") return VRMHumanBoneName.Head;
  if (k === "upperchest") return VRMHumanBoneName.UpperChest;
  if (k === "chest") return VRMHumanBoneName.Chest;
  if (k === "hips") return VRMHumanBoneName.Hips;
  if (k === "lefthand") return VRMHumanBoneName.LeftHand;
  if (k === "righthand") return VRMHumanBoneName.RightHand;

  // default anchor
  return VRMHumanBoneName.Head;
}
