(function (root) {
  'use strict';

  const marker = document.createElement('span');
  marker.className = 'road-mark';
  marker.hidden = true;
  marker.setAttribute('aria-hidden', 'true');
  document.querySelector('.prototype').append(marker);
  let held = null;

  /**
   * 在本帧取景完成后绘制落点与握持提示，无返回值。
   * pulse 是关卡寻路时记录的世界点，handle 只传已接管指针的机关。
   * 使用各关原有的反馈时长（秒），不重新拾取、不拦截输入或推进时间。
   */
  function draw(renderer, pulse, handle, duration = 0.55) {
    if (held !== handle) {
      held?.removeAttribute('data-held');
      held = handle;
      held?.setAttribute('data-held', '');
    }

    // 前四关使用 elapsed，后续关卡使用 time；箱子和斜坡在动画结束后仍保留落点。
    const age = pulse ? (pulse.elapsed ?? pulse.time) : duration;
    if (held || age >= duration) {
      if (!marker.hidden) marker.hidden = true;
      return;
    }
    const point = renderer.project(pulse.point);
    const progress = age / duration;
    marker.hidden = false;
    marker.classList.toggle('blocked', !pulse.valid);
    marker.style.transform = 'translate(' + point.x + 'px,' + point.y + 'px)';
    marker.style.opacity = String(Math.min(1, (1 - progress) * 2));
    marker.style.setProperty('--spread', String(0.55 + progress * 0.8));
  }

  root.IllusionFeedback = Object.freeze({ draw });
})(window);
