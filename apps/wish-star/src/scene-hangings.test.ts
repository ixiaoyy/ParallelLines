import { PerspectiveCamera, Scene } from "three";
import { describe, expect, it } from "vitest";

import { createWishHangings, hangingAnchor, hangingDetail, hangingPulse } from "./scene-hangings";
import { TREE_CONFIG } from "./upstream-geometry";

describe("挂件场景", () => {
  it("全景只有光点，靠近时显出小挂件，拉远回到全景", () => {
    expect(hangingDetail(35)).toBe(0);
    expect(hangingDetail(16)).toBeGreaterThan(0);
    expect(hangingDetail(16)).toBeLessThan(hangingDetail(13));
    expect(hangingDetail(10)).toBe(1);
    expect(hangingDetail(35)).toBe(0);
  });

  it("把旧的树外坐标收回枝叶，已在树内的点保持不变", () => {
    const stored: [number, number, number] = [1.2, 4.2, 2.6];
    const anchor = hangingAnchor(stored);
    const radius = (0.5 - stored[1] / TREE_CONFIG.treeHeight) * TREE_CONFIG.treeRadius;
    expect(Math.hypot(anchor.x, anchor.z)).toBeLessThan(radius);
    expect(anchor.y).toBe(stored[1]);
    expect(stored).toEqual([1.2, 4.2, 2.6]);
    expect(hangingAnchor([0.5, 3, 1]).toArray()).toEqual([0.5, 3, 1]);
  });

  it("放置或送光的闪光只持续一瞬，不循环", () => {
    expect(hangingPulse(-1)).toBe(0);
    expect(hangingPulse(0)).toBe(1);
    expect(hangingPulse(0.3)).toBeGreaterThan(0);
    expect(hangingPulse(0.7)).toBe(0);
    expect(hangingPulse(4)).toBe(0);
  });

  it("远景光点不会打开内容；近景命中小挂件的实际边缘", () => {
    const scene = new Scene();
    const camera = new PerspectiveCamera(38, 1, 0.1, 100);
    const layer = createWishHangings(scene);
    layer.sync([{ id: "sample-ball", kind: "star", ornament: "ball", place: [0, 0, 2] }]);
    const rect = { left: 0, top: 0, width: 800, height: 800 };
    camera.position.set(0, 0, 35);
    camera.updateMatrixWorld();
    layer.draw(camera, 120, 1, true);
    expect(layer.pick(camera, rect, { clientX: 400, clientY: 405, pointerType: "mouse" }))
      .toBeUndefined();

    camera.position.z = 4;
    camera.updateMatrixWorld();
    layer.draw(camera, 150, 1, true);
    scene.updateMatrixWorld();
    expect(layer.pick(camera, rect, { clientX: 459, clientY: 500, pointerType: "mouse" }))
      .toBe("sample-ball");
    layer.dispose();
  });

  it("近景祝福卡生成实体并可在正中拾取，拉远后收起为光点", () => {
    const scene = new Scene();
    const camera = new PerspectiveCamera(38, 1, 0.1, 100);
    const layer = createWishHangings(scene);
    layer.sync([{
      id: "wish-card-1",
      kind: "card",
      place: [0, 0, 2],
      preview: "愿新的一年平安喜乐",
    }]);
    const rect = { left: 0, top: 0, width: 800, height: 800 };

    camera.position.set(0, -0.25, 6);
    camera.updateMatrixWorld();
    layer.draw(camera, 200, 1, true);
    scene.updateMatrixWorld();
    expect(layer.pick(camera, rect, { clientX: 400, clientY: 400, pointerType: "mouse" }))
      .toBe("wish-card-1");

    camera.position.set(0, 0, 35);
    camera.updateMatrixWorld();
    layer.draw(camera, 240, 1, true);
    expect(layer.pick(camera, rect, { clientX: 400, clientY: 400, pointerType: "mouse" }))
      .toBeUndefined();
    layer.dispose();
  });
});
