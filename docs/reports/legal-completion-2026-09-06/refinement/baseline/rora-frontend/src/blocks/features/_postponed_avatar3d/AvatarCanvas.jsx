import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Suspense } from "react";
import VrmAvatarModel from "./VrmAvatarModel.jsx";

export default function AvatarCanvas({ baseUrl, equippedItems }) {
  return (
    <div style={{ width: "100%", height: "100%", minHeight: 0 }}>
      <Canvas camera={{ position: [0, 1.35, 2.6], fov: 35 }}>
        <ambientLight intensity={0.8} />
        <directionalLight position={[3, 6, 3]} intensity={1.6} />
        <directionalLight position={[-3, 2, 2]} intensity={0.6} />

        <Suspense fallback={null}>
          <VrmAvatarModel url={baseUrl} equippedItems={equippedItems} />
        </Suspense>

        <OrbitControls
          enablePan={false}
          minDistance={1.8}
          maxDistance={3.5}
          target={[0, 0.9, 0]}
        />
      </Canvas>
    </div>
  );
}
