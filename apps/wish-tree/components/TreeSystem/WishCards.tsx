import { useEffect, useMemo, useRef } from "react";
import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

import { EXAMPLE_WISH_CARDS } from "../../constants";
import { useStore } from "../../store";
import type { HangingCard } from "../../types";
import { wishBranchPosition } from "../../utils/wishBranches";
import WishCardReader from "../WishCardReader";

const origin = new Float32Array([0, 0, 0]);
const EXAMPLE_CARD_DATE = Date.parse("2026-12-25T00:00:00+08:00");

/** 同一个枝头负责远处的星光和近处的折纸；读信时镜头和树都不冻结。 */
function HangingWish({ card }: { card: HangingCard }) {
  const root = useRef<THREE.Group>(null);
  const light = useRef<THREE.PointsMaterial>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const dimensions = useRef({ width: 0, height: 0 });
  const landed = useRef(performance.now());
  const lastRead = useRef(-Infinity);
  const openingSide = useRef(0);
  const point = useMemo(() => new THREE.Vector3(), []);
  const open = useStore(state => state.readingCardId === card.id);

  useFrame(({ camera, size }) => {
    if (!root.current || !light.current) return;
    const { morphProgress, treeState, readWish } = useStore.getState();
    wishBranchPosition(card.branch, morphProgress, root.current.position);
    root.current.getWorldPosition(point);
    const distance = point.distanceTo(camera.position);
    const radius = Math.hypot(point.x, point.z) * Math.hypot(camera.position.x, camera.position.z);
    const facing = radius ? (point.x * camera.position.x + point.z * camera.position.z) / radius : 1;
    point.project(camera);
    const onTree = !treeState.startsWith("RIDE") && point.z < 1 && point.z > -1 &&
      Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && facing > 0;

    // 刚送达时即使在远景也能认出这张纸，随后渐隐；树背面不透出可点击的信。
    const now = performance.now();
    const fresh = 1 - THREE.MathUtils.smoothstep((now - landed.current) / 1000, 4, 6);
    const near = 1 - THREE.MathUtils.smoothstep(distance, 20, 36);
    if (open) lastRead.current = now;
    // 远处读完也先沿折痕合回去，再把这张纸淡回光点。
    const folding = 1 - THREE.MathUtils.smoothstep(now - lastRead.current, 700, 1250);
    const amount = onTree ? Math.max(fresh, near, folding) * THREE.MathUtils.smoothstep(facing, 0, 0.24) : 0;
    light.current.opacity = (1 - amount) * (facing > 0 ? 0.94 : 0.32);
    if (!anchor.current) return;
    const opacity = String(Math.round(amount * 100) / 100);
    if (anchor.current.style.opacity !== opacity) {
      anchor.current.style.opacity = opacity;
      anchor.current.style.visibility = amount > 0.02 ? "visible" : "hidden";
      anchor.current.inert = amount < 0.32;
    }

    if (!open) { openingSide.current = 0; return; }
    if (!onTree) { readWish(null); return; }
    // 挂点在纸角，优先向树身外侧翻开；窄屏借用有空位的一侧，移动时不换边。
    const { width, height } = dimensions.current;
    const x = (1 + point.x) * size.width / 2, y = (1 - point.y) * size.height / 2 + 7;
    if (!openingSide.current) {
      const outside = point.x < -0.04 ? -1 : 1;
      const room = outside < 0 ? x : size.width - x;
      openingSide.current = room >= width - 16 ? outside : (x < size.width / 2 ? 1 : -1);
    }
    const dx = THREE.MathUtils.clamp(x + openingSide.current * (width / 2 - 18),
      12 + width / 2, size.width - 12 - width / 2) - x;
    const dy = THREE.MathUtils.clamp(y + height / 2 - 3, 12 + height / 2,
      size.height - Math.min(76, size.height * 0.14) - height / 2) - y;
    anchor.current.style.setProperty("--shift-x", `${dx.toFixed(1)}px`);
    anchor.current.style.setProperty("--shift-y", `${dy.toFixed(1)}px`);
  });

  return (
    <group ref={root}>
      <points raycast={() => {}}>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[origin, 3]} /></bufferGeometry>
        <pointsMaterial ref={light} color="#ffdd91" size={0.15} transparent
          blending={THREE.AdditiveBlending} depthWrite={false} />
      </points>
      <Html ref={anchor} className="wish-anchor" wrapperClass={open ? "wish-mount is-reading" : "wish-mount"}
        style={{ pointerEvents: "none" }} zIndexRange={[2, 2]}>
        <WishCardReader card={card} open={open} dimensions={dimensions} />
      </Html>
    </group>
  );
}

export default function WishCards() {
  const userCards = useStore(state => state.wishCards);
  const showExampleCards = useStore(state => state.showExampleCards);
  const language = useStore(state => state.language);
  const cards = useMemo<HangingCard[]>(() => {
    if (!showExampleCards) return userCards;
    const occupied = new Set(userCards.map(c => c.branch));
    const presets: HangingCard[] = EXAMPLE_WISH_CARDS
      .filter(c => !occupied.has(c.branch))
      .map(c => ({ id: c.id, branch: c.branch, text: language === "zh" ? c.zh : c.en, createdAt: EXAMPLE_CARD_DATE }));
    return [...presets, ...userCards];
  }, [userCards, showExampleCards, language]);
  const stage = useThree(state => state.events.connected || state.gl.domElement) as HTMLElement;
  const hasWishes = cards.length > 0;

  useEffect(() => {
    if (!hasWishes) return;
    const doc = stage.ownerDocument;
    let tap: { id: number; x: number; y: number } | null = null;
    const cancel = () => { tap = null; };
    const down = (e: PointerEvent) => {
      tap = e.isPrimary && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    };
    const move = (e: PointerEvent) => {
      if (tap && e.pointerId === tap.id && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) cancel();
    };
    const click = (e: MouseEvent) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      // 判整段轨迹而非起终点；从纸上起拖又拖回原地，也只算移动镜头。键盘点击不受影响。
      const dragged = e.detail !== 0 && (!tap || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8);
      cancel();
      if (dragged) {
        if (target.closest(".wish-pick")) e.stopPropagation();
        return;
      }
      if (!target.closest(".branch-letter") && useStore.getState().readingCardId !== null) {
        useStore.getState().readWish(null);
      }
    };
    const escape = (e: KeyboardEvent) => {
      const state = useStore.getState();
      if (e.key !== "Escape" || state.readingCardId === null) return;
      doc.getElementById(`wish-pick-${state.readingCardId}`)?.focus({ preventScroll: true });
      state.readWish(null);
    };
    const zoom = () => {
      if (useStore.getState().readingCardId !== null) useStore.getState().readWish(null);
    };
    stage.addEventListener("pointerdown", down, true);
    doc.addEventListener("pointermove", move, true);
    doc.addEventListener("pointercancel", cancel, true);
    stage.addEventListener("click", click, true);
    stage.addEventListener("wheel", zoom, { passive: true });
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", escape);
    return () => {
      stage.removeEventListener("pointerdown", down, true);
      doc.removeEventListener("pointermove", move, true);
      doc.removeEventListener("pointercancel", cancel, true);
      stage.removeEventListener("click", click, true);
      stage.removeEventListener("wheel", zoom);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", escape);
    };
  }, [stage, hasWishes]);

  return <>{cards.map(card => <HangingWish key={card.id} card={card} />)}</>;
}
