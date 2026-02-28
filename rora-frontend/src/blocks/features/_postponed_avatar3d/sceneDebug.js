export function logSceneNodes(root, label = "scene") {
  if (!root) return;
  const rows = [];
  root.traverse((o) => {
    if (!o.name) return;
    const type = o.type;
    // meshes + bones are the interesting parts
    if (type.includes("Mesh") || type.includes("Bone") || type === "Group") {
      rows.push({ name: o.name, type });
    }
  });
  console.groupCollapsed(`[avatar3d] ${label} nodes (${rows.length})`);
  console.table(rows.slice(0, 250)); // keep it sane
  console.groupEnd();
}
