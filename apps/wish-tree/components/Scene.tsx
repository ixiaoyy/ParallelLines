import React, { Suspense, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, PerspectiveCamera } from '@react-three/drei';
import { Bloom, EffectComposer, Vignette, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import ChristmasTree from './TreeSystem';
import Snow from './Snow';
import CameraRig from './CameraRig';
import { COLORS, TOUCH_LAYOUT } from '../constants';

/** 先画树，再加载环境反射；高光资源不阻塞首个可见粒子帧。 */
function DeferredEnvironment() {
  const [ready,setReady]=useState(false);
  const started=React.useRef(false);
  useFrame(()=>{
    if (started.current) return;
    started.current=true;
    requestAnimationFrame(()=>setReady(true));
  });
  return ready ? <Suspense fallback={null}><Environment files={`${import.meta.env.BASE_URL}static/environment/potsdamer_platz_1k.hdr`}/></Suspense> : null;
}

const Scene: React.FC = () => {
  return (
    <Canvas
      shadows
      // 触屏限制后处理的像素量，保留彩灯辉光和粒子数。
      dpr={[1, TOUCH_LAYOUT ? 1.5 : 2]}
      gl={{
        antialias: false,
        powerPreference: "high-performance",
        alpha: false,
        stencil: false,
        depth: true
      }}
    >
      <color attach="background" args={[COLORS.background]} />

      {/*
         Camera Position:
         - Further back (Z=50) to ensure full tree visibility including base rings.
         - Positioned higher (Y=6) for a better angle.
      */}
      <PerspectiveCamera makeDefault position={[0, 6, 50]} fov={40} />

      {/* Camera Rig handles all controls (Mouse, Keyboard, Gesture) */}
      <CameraRig />

      {/* Lighting */}
      <ambientLight intensity={0.1} color="#330011" />
      <spotLight
        position={[20, 30, 10]}
        angle={0.5}
        penumbra={1}
        intensity={2}
        color="#fff0f5"
      />
      <pointLight position={[-10, 5, -10]} intensity={1.5} color="#ffaa00" />

      {/*
         Content Group:
         - Positioned at Y=-2 to elevate the tree structure relative to the center
      */}
      <group position={[0, -2, 0]}>
        <ChristmasTree />
      </group>

      <Snow />

      {/* Post Processing */}
      <EffectComposer enableNormalPass={false} multisampling={TOUCH_LAYOUT ? 0 : 4}>
        {/* Cinematic Bloom */}
        <Bloom
            luminanceThreshold={0.2}
            mipmapBlur
            intensity={1.2}
            radius={0.6}
            levels={TOUCH_LAYOUT ? 5 : 8}
        />
        <Vignette eskil={false} offset={0.1} darkness={1.0} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>

      <DeferredEnvironment />
    </Canvas>
  );
};

export default Scene;
