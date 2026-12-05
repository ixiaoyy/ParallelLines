<template>
  <section
    class="world-window"
    :class="{ 'is-switching': switching, 'is-preview': preview }"
    aria-label="世界开一扇窗"
  >
    <!-- 1. 暖米色阳光墙面与左侧斑驳枝叶树影 -->
    <svg
      class="ww-wall-svg"
      viewBox="0 0 1024 614"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient :id="`${svgId}-wall-bg`" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ece0d2" />
          <stop offset="48%" stop-color="#e2d4c4" />
          <stop offset="100%" stop-color="#cfc0ae" />
        </linearGradient>
        <linearGradient :id="`${svgId}-sunbeam-left`" x1="0%" y1="15%" x2="100%" y2="65%">
          <stop offset="0%" stop-color="#fff4e2" stop-opacity="0.72" />
          <stop offset="65%" stop-color="#f7e4c8" stop-opacity="0.22" />
          <stop offset="100%" stop-color="#e5d5c3" stop-opacity="0" />
        </linearGradient>
        <filter :id="`${svgId}-dapple-blur`" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>

      <rect width="1024" height="614" :fill="`url(#${svgId}-wall-bg)`" />
      <polygon points="0,70 112,180 112,545 0,545" :fill="`url(#${svgId}-sunbeam-left)`" />

      <!-- 左侧墙面柔和阳光树叶投影 -->
      <g :filter="`url(#${svgId}-dapple-blur)`" fill="#b39b82" opacity="0.34">
        <ellipse cx="26" cy="195" rx="22" ry="11" transform="rotate(-28 26 195)" />
        <ellipse cx="52" cy="222" rx="18" ry="9" transform="rotate(18 52 222)" />
        <ellipse cx="18" cy="248" rx="24" ry="10" transform="rotate(-15 18 248)" />
        <ellipse cx="64" cy="268" rx="20" ry="9" transform="rotate(-32 64 268)" />
        <ellipse cx="34" cy="302" rx="26" ry="11" transform="rotate(12 34 302)" />
        <ellipse cx="72" cy="336" rx="19" ry="8" transform="rotate(-24 72 336)" />
        <ellipse cx="22" cy="360" rx="25" ry="11" transform="rotate(-18 22 360)" />
        <ellipse cx="56" cy="396" rx="21" ry="9" transform="rotate(22 56 396)" />
        <path d="M-8,170 Q45,250 86,355" stroke="#ab9278" stroke-width="5" fill="none" />
      </g>
    </svg>

    <!-- 2. 窗洞中央实时世界视口（位于窗框开口内，左右透视玻璃格会自然透出此层画面） -->
    <div
      class="ww-opening"
      :class="{
        'is-livestream': !preview && currentScene.kind === 'livestream',
        'is-full-disk': !preview && isFullDisk,
      }"
    >
      <!-- 组件库静态预览：还原参考图的雪山晚霞湖泊松林窗景，不发起外部请求 -->
      <svg
        v-if="preview"
        class="ww-sunset-preview"
        viewBox="0 0 756 432"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient :id="`${svgId}-sky-grad`" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#3b6ea5" />
            <stop offset="38%" stop-color="#7c8eb8" />
            <stop offset="68%" stop-color="#e88b4f" />
            <stop offset="92%" stop-color="#ffbe4f" />
            <stop offset="100%" stop-color="#ffe58f" />
          </linearGradient>
          <radialGradient :id="`${svgId}-sun-glow`" cx="72%" cy="49%" r="32%">
            <stop offset="0%" stop-color="#fffbe0" stop-opacity="1" />
            <stop offset="22%" stop-color="#ffc845" stop-opacity="0.88" />
            <stop offset="60%" stop-color="#f07838" stop-opacity="0.35" />
            <stop offset="100%" stop-color="#f07838" stop-opacity="0" />
          </radialGradient>
          <linearGradient :id="`${svgId}-lake-grad`" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#355273" />
            <stop offset="45%" stop-color="#7c7d92" />
            <stop offset="72%" stop-color="#f5a347" />
            <stop offset="100%" stop-color="#60738c" />
          </linearGradient>
        </defs>
        <rect width="756" height="432" :fill="`url(#${svgId}-sky-grad)`" />
        <rect width="756" height="432" :fill="`url(#${svgId}-sun-glow)`" />
        <!-- 晚霞云层 -->
        <g fill="#574d6e" opacity="0.58">
          <ellipse cx="210" cy="86" rx="135" ry="26" />
          <ellipse cx="330" cy="112" rx="110" ry="20" />
          <ellipse cx="520" cy="96" rx="95" ry="16" />
        </g>
        <g fill="#f59a56" opacity="0.52">
          <ellipse cx="255" cy="100" rx="115" ry="14" />
          <ellipse cx="430" cy="128" rx="125" ry="14" />
          <ellipse cx="610" cy="118" rx="88" ry="12" />
        </g>
        <!-- 落日 -->
        <circle cx="544" cy="210" r="11" fill="#fffef0" />
        <!-- 远山与雪峰 -->
        <polygon points="0,248 92,168 168,196 238,182 328,226 420,220 512,232 612,204 706,222 756,214 756,262 0,262" fill="#465c78" />
        <polygon points="92,168 122,198 76,206" fill="#f7e7d9" opacity="0.85" />
        <polygon points="168,196 195,216 150,218" fill="#f7e7d9" opacity="0.75" />
        <!-- 湖泊与落日金波 -->
        <rect x="0" y="246" width="756" height="186" :fill="`url(#${svgId}-lake-grad)`" />
        <ellipse cx="544" cy="312" rx="22" ry="62" fill="#ffd466" opacity="0.65" />
        <!-- 中景森林半岛与近景松林 -->
        <polygon points="0,232 145,246 310,278 456,288 420,304 190,312 0,305" fill="#23402e" />
        <polygon points="0,318 68,298 136,342 240,330 356,368 510,362 652,324 756,296 756,432 0,432" fill="#183022" />
      </svg>

      <!-- 实时卫星云图 / 精选图集 -->
      <template v-else-if="currentScene.kind !== 'livestream'">
        <img
          v-if="imageSrc"
          v-show="!imageFailed"
          :key="imageSrc"
          class="ww-image"
          :class="{ 'is-loaded': imageLoaded, 'is-cover': !isFullDisk }"
          :src="imageSrc"
          :alt="galleryPhoto?.title ?? `${currentScene.title}（${currentScene.provider}）`"
          referrerpolicy="no-referrer"
          decoding="async"
          @load="onImageLoad"
          @error="onImageError"
        />
        <div v-if="!imageLoaded && !imageFailed" class="ww-overlay-state" role="status">
          <span class="ww-spinner" aria-hidden="true" />
          <span>{{ isGallery ? '正在推窗迎接远方风景…' : '正在接收实时卫星云图…' }}</span>
        </div>
        <div v-if="imageFailed" class="ww-overlay-state is-error" role="status">
          <p class="ww-error-title">这扇窗暂时拉不开</p>
          <p class="ww-error-desc">当前图源加载失败，可稍后重试或换一扇窗。</p>
          <div class="ww-error-actions">
            <button type="button" class="ww-mini-btn" @click="refreshNow">重试</button>
            <button type="button" class="ww-mini-btn is-primary" @click="switchNext">换一扇</button>
          </div>
        </div>
      </template>

      <!-- 康奈尔鸟站直播（默认静音） -->
      <template v-else>
        <!-- YouTube 嵌入播放器需要来源识别；跨站只发送站点源，不发送工作台路径。 -->
        <iframe
          :key="embedSrc"
          class="ww-frame"
          :src="embedSrc"
          :title="`${currentScene.title}（默认静音）`"
          referrerpolicy="strict-origin-when-cross-origin"
          allow="autoplay; encrypted-media; picture-in-picture"
          sandbox="allow-scripts allow-same-origin allow-presentation"
          allowfullscreen
        />
      </template>
    </div>

    <!-- 操作条独立于窗洞裁切层，窄卡用下拉框保留分类与刷新、静音入口。 -->
    <div v-if="!preview" class="ww-floating-hud">
      <div class="ww-tabs" role="tablist" aria-label="窗景分类">
        <button
          v-for="tab in WORLD_WINDOW_CATEGORIES"
          :key="tab.value"
          type="button"
          role="tab"
          class="ww-tab"
          :aria-selected="category === tab.value"
          :class="{ 'is-active': category === tab.value }"
          @click="selectCategory(tab.value)"
        >
          {{ tab.label }}
        </button>
      </div>
      <select v-model="categorySelection" class="ww-category-select" aria-label="窗景分类">
        <option v-for="tab in WORLD_WINDOW_CATEGORIES" :key="tab.value" :value="tab.value">
          {{ tab.label }}
        </option>
      </select>
      <button
        v-if="currentScene.kind === 'livestream'"
        type="button"
        class="ww-hud-btn"
        :aria-pressed="!muted"
        :title="muted ? '当前默认静音，点击开启声音' : '点击恢复静音'"
        @click="toggleMute"
      >
        {{ muted ? '🔇 静音' : '🔊 已开声' }}
      </button>
      <button
        v-else
        type="button"
        class="ww-hud-btn"
        :title="isGallery ? '立即刷新图片' : '立即刷新云图'"
        :aria-label="isGallery ? '立即刷新图片' : '立即刷新云图'"
        @click="refreshNow"
      >
        ↻ 刷新
      </button>
    </div>

    <!-- 3. 1:1 欧式立体木线窗套 + 左右双扇透视六格平开窗 + 黄铜合页执手 + 突出阳光窗台 -->
    <svg
      class="ww-frame-svg"
      viewBox="0 0 1024 614"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <!-- 外窗套立体渐变 -->
        <linearGradient :id="`${svgId}-casing-top`" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#f7efe5" />
          <stop offset="45%" stop-color="#e5d7c7" />
          <stop offset="100%" stop-color="#bfa992" />
        </linearGradient>
        <linearGradient :id="`${svgId}-casing-bottom`" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#f8f1e8" />
          <stop offset="55%" stop-color="#e4d6c5" />
          <stop offset="100%" stop-color="#b8a28b" />
        </linearGradient>
        <linearGradient :id="`${svgId}-casing-left`" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#f5ece1" />
          <stop offset="55%" stop-color="#e2d4c3" />
          <stop offset="100%" stop-color="#c3ae98" />
        </linearGradient>
        <linearGradient :id="`${svgId}-casing-right`" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#bfa992" />
          <stop offset="48%" stop-color="#ded0bf" />
          <stop offset="100%" stop-color="#cbb8a4" />
        </linearGradient>

        <!-- 窗扇奶油白木框与玻璃高光反射 -->
        <linearGradient :id="`${svgId}-sash-wood`" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#e6d8c7" />
          <stop offset="65%" stop-color="#f3eae0" />
          <stop offset="100%" stop-color="#d5c3ae" />
        </linearGradient>
        <linearGradient :id="`${svgId}-sash-wood-r`" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#f5ede3" />
          <stop offset="45%" stop-color="#e6d8c7" />
          <stop offset="100%" stop-color="#cab6a0" />
        </linearGradient>
        <linearGradient :id="`${svgId}-glass-sheen`" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#dff0ff" stop-opacity="0.34" />
          <stop offset="42%" stop-color="#ffffff" stop-opacity="0.12" />
          <stop offset="68%" stop-color="#ffdcb8" stop-opacity="0.22" />
          <stop offset="100%" stop-color="#8ab4d8" stop-opacity="0.26" />
        </linearGradient>

        <!-- 拉丝黄铜金属渐变 -->
        <linearGradient :id="`${svgId}-brass`" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#6e4b16" />
          <stop offset="32%" stop-color="#d8ad5c" />
          <stop offset="55%" stop-color="#f7df9c" />
          <stop offset="82%" stop-color="#b68432" />
          <stop offset="100%" stop-color="#5c3d0e" />
        </linearGradient>

        <!-- 窗台顶面与前唇渐变 -->
        <linearGradient :id="`${svgId}-sill-top`" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#e5d7c7" />
          <stop offset="28%" stop-color="#f7efe6" />
          <stop offset="72%" stop-color="#fcf7f0" />
          <stop offset="100%" stop-color="#e6d9c9" />
        </linearGradient>
        <linearGradient :id="`${svgId}-sill-lip`" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ece0d2" />
          <stop offset="45%" stop-color="#d8c8b6" />
          <stop offset="100%" stop-color="#b9a590" />
        </linearGradient>
        <linearGradient :id="`${svgId}-sill-shadow`" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#7c6650" stop-opacity="0.36" />
          <stop offset="100%" stop-color="#7c6650" stop-opacity="0" />
        </linearGradient>

        <!-- 挖空外窗套与左右双扇6格窗芯的复合遮罩 -->
        <mask :id="`${svgId}-left-sash-mask`">
          <polygon points="138,56 226,112 226,446 138,498" fill="#fff" />
          <!-- 左窗扇 2列×3行 6格透视玻璃孔 -->
          <polygon points="148,74 182,95 182,202 148,195" fill="#000" />
          <polygon points="190,100 218,118 218,210 190,204" fill="#000" />
          <polygon points="148,207 182,213 182,341 148,347" fill="#000" />
          <polygon points="190,215 218,220 218,334 190,339" fill="#000" />
          <polygon points="148,359 182,352 182,459 148,480" fill="#000" />
          <polygon points="190,350 218,345 218,436 190,454" fill="#000" />
        </mask>

        <mask :id="`${svgId}-right-sash-mask`">
          <polygon points="886,56 798,112 798,446 886,498" fill="#fff" />
          <!-- 右窗扇 2列×3行 6格透视玻璃孔 -->
          <polygon points="876,74 842,95 842,202 876,195" fill="#000" />
          <polygon points="834,100 806,118 806,210 834,204" fill="#000" />
          <polygon points="876,207 842,213 842,341 876,347" fill="#000" />
          <polygon points="834,215 806,220 806,334 834,339" fill="#000" />
          <polygon points="876,359 842,352 842,459 876,480" fill="#000" />
          <polygon points="834,350 806,345 806,436 834,454" fill="#000" />
        </mask>
      </defs>

      <!-- 外窗套墙面环境投影 -->
      <rect x="88" y="24" width="852" height="512" rx="3" fill="#6f5a45" opacity="0.18" />

      <!-- 外窗套四边 45° 斜接立体木线框（中空，完全不挡中央窗景） -->
      <polygon points="90,20 934,20 890,62 134,62" :fill="`url(#${svgId}-casing-top)`" />
      <polygon points="134,494 890,494 934,526 90,526" :fill="`url(#${svgId}-casing-bottom)`" />
      <polygon points="90,20 134,62 134,494 90,526" :fill="`url(#${svgId}-casing-left)`" />
      <polygon points="934,20 934,526 890,494 890,62" :fill="`url(#${svgId}-casing-right)`" />

      <!-- 欧式多层线脚凹槽与 45° 斜接拼缝细线 -->
      <rect x="90" y="20" width="844" height="506" fill="none" stroke="#f9f3eb" stroke-width="1.6" />
      <rect x="105" y="34" width="814" height="478" fill="none" stroke="#b9a38d" stroke-width="1.8" />
      <rect x="107" y="36" width="810" height="474" fill="none" stroke="#f7efe5" stroke-width="1.4" />
      <rect x="122" y="50" width="780" height="450" fill="none" stroke="#a68f78" stroke-width="2" />
      <rect x="134" y="62" width="756" height="432" fill="none" stroke="#7d6853" stroke-width="2" />
      <!-- 四角 45° 斜拼木纹接缝 -->
      <g stroke="#b8a38d" stroke-width="1.2" opacity="0.75">
        <line x1="90" y1="20" x2="134" y2="62" />
        <line x1="934" y1="20" x2="890" y2="62" />
        <line x1="90" y1="526" x2="134" y2="494" />
        <line x1="934" y1="526" x2="890" y2="494" />
      </g>

      <!-- 左平开窗扇组 -->
      <g class="ww-sash-left">
        <!-- 6格半透明高光玻璃（透出底层实时画面） -->
        <g :fill="`url(#${svgId}-glass-sheen)`">
          <polygon points="148,74 182,95 182,202 148,195" />
          <polygon points="190,100 218,118 218,210 190,204" />
          <polygon points="148,207 182,213 182,341 148,347" />
          <polygon points="190,215 218,220 218,334 190,339" />
          <polygon points="148,359 182,352 182,459 148,480" />
          <polygon points="190,350 218,345 218,436 190,454" />
        </g>
        <!-- 玻璃斜向天光反射亮带 -->
        <polygon points="150,95 216,132 216,162 150,130" fill="#ffffff" opacity="0.16" />
        <polygon points="150,245 216,258 216,282 150,274" fill="#fff6eb" opacity="0.14" />

        <!-- 左窗扇木框主体（镂空6格） -->
        <rect x="136" y="54" width="96" height="448" :fill="`url(#${svgId}-sash-wood)`" :mask="`url(#${svgId}-left-sash-mask)`" />
        <!-- 窗扇内侧自由边立体木厚面 -->
        <polygon points="226,112 233,115 233,443 226,446" fill="#f7efe6" stroke="#c5b09a" stroke-width="0.9" />
        <!-- 窗格内沿受光细高光边 -->
        <g fill="none" stroke="#fbf5ee" stroke-width="1.1" opacity="0.85">
          <polygon points="148,74 182,95 182,202 148,195" />
          <polygon points="190,100 218,118 218,210 190,204" />
          <polygon points="148,207 182,213 182,341 148,347" />
          <polygon points="190,215 218,220 218,334 190,339" />
          <polygon points="148,359 182,352 182,459 148,480" />
          <polygon points="190,350 218,345 218,436 190,454" />
        </g>
        <polygon points="138,56 226,112 226,446 138,498" fill="none" stroke="#9e8770" stroke-width="1.3" />

        <!-- 左侧 3 枚立体黄铜合页（上、中、下） -->
        <g :fill="`url(#${svgId}-brass)`" stroke="#5b3d10" stroke-width="0.7">
          <rect x="129" y="108" width="12" height="36" rx="2" />
          <line x1="129" y1="120" x2="141" y2="120" stroke="#5b3d10" stroke-width="0.9" />
          <line x1="129" y1="132" x2="141" y2="132" stroke="#5b3d10" stroke-width="0.9" />

          <rect x="129" y="264" width="12" height="36" rx="2" />
          <line x1="129" y1="276" x2="141" y2="276" stroke="#5b3d10" stroke-width="0.9" />
          <line x1="129" y1="288" x2="141" y2="288" stroke="#5b3d10" stroke-width="0.9" />

          <rect x="129" y="420" width="12" height="36" rx="2" />
          <line x1="129" y1="432" x2="141" y2="432" stroke="#5b3d10" stroke-width="0.9" />
          <line x1="129" y1="444" x2="141" y2="444" stroke="#5b3d10" stroke-width="0.9" />
        </g>

        <!-- 左窗扇弯曲黄铜执手 -->
        <g>
          <rect x="219" y="282" width="7" height="34" rx="2.5" :fill="`url(#${svgId}-brass)`" stroke="#5c3d0e" stroke-width="0.7" />
          <path
            d="M223,294 C211,294 209,297 209,305 L209,324 C209,327 213,327 213,324 L213,306 C213,300 215,299 223,299 Z"
            :fill="`url(#${svgId}-brass)`"
            stroke="#5c3d0e"
            stroke-width="0.7"
          />
          <path
            d="M225,295 C235,295 237,298 237,306 L237,322 C237,325 233,325 233,322 L233,307 C233,301 231,300 225,300 Z"
            :fill="`url(#${svgId}-brass)`"
            stroke="#5c3d0e"
            stroke-width="0.7"
          />
        </g>
      </g>

      <!-- 右平开窗扇组 -->
      <g class="ww-sash-right">
        <!-- 6格半透明高光玻璃 -->
        <g :fill="`url(#${svgId}-glass-sheen)`">
          <polygon points="876,74 842,95 842,202 876,195" />
          <polygon points="834,100 806,118 806,210 834,204" />
          <polygon points="876,207 842,213 842,341 876,347" />
          <polygon points="834,215 806,220 806,334 834,339" />
          <polygon points="876,359 842,352 842,459 876,480" />
          <polygon points="834,350 806,345 806,436 834,454" />
        </g>
        <polygon points="874,98 808,135 808,165 874,132" fill="#ffffff" opacity="0.15" />
        <polygon points="874,250 808,262 808,286 874,278" fill="#fff6eb" opacity="0.14" />

        <!-- 右窗扇木框主体（镂空6格） -->
        <rect x="792" y="54" width="96" height="448" :fill="`url(#${svgId}-sash-wood-r)`" :mask="`url(#${svgId}-right-sash-mask)`" />
        <!-- 窗扇内侧自由边立体木厚面 -->
        <polygon points="798,112 791,115 791,443 798,446" fill="#d8c6b2" stroke="#ad967f" stroke-width="0.9" />
        <g fill="none" stroke="#fbf5ee" stroke-width="1.1" opacity="0.82">
          <polygon points="876,74 842,95 842,202 876,195" />
          <polygon points="834,100 806,118 806,210 834,204" />
          <polygon points="876,207 842,213 842,341 876,347" />
          <polygon points="834,215 806,220 806,334 834,339" />
          <polygon points="876,359 842,352 842,459 876,480" />
          <polygon points="834,350 806,345 806,436 834,454" />
        </g>
        <polygon points="886,56 798,112 798,446 886,498" fill="none" stroke="#9e8770" stroke-width="1.3" />

        <!-- 右侧 3 枚立体黄铜合页 -->
        <g :fill="`url(#${svgId}-brass)`" stroke="#5b3d10" stroke-width="0.7">
          <rect x="883" y="108" width="12" height="36" rx="2" />
          <line x1="883" y1="120" x2="895" y2="120" stroke="#5b3d10" stroke-width="0.9" />
          <line x1="883" y1="132" x2="895" y2="132" stroke="#5b3d10" stroke-width="0.9" />

          <rect x="883" y="264" width="12" height="36" rx="2" />
          <line x1="883" y1="276" x2="895" y2="276" stroke="#5b3d10" stroke-width="0.9" />
          <line x1="883" y1="288" x2="895" y2="288" stroke="#5b3d10" stroke-width="0.9" />

          <rect x="883" y="420" width="12" height="36" rx="2" />
          <line x1="883" y1="432" x2="895" y2="432" stroke="#5b3d10" stroke-width="0.9" />
          <line x1="883" y1="444" x2="895" y2="444" stroke="#5b3d10" stroke-width="0.9" />
        </g>

        <!-- 右窗扇弯曲黄铜执手 -->
        <g>
          <rect x="798" y="282" width="7" height="34" rx="2.5" :fill="`url(#${svgId}-brass)`" stroke="#5c3d0e" stroke-width="0.7" />
          <path
            d="M801,294 C813,294 815,297 815,305 L815,324 C815,327 811,327 811,324 L811,306 C811,300 809,299 801,299 Z"
            :fill="`url(#${svgId}-brass)`"
            stroke="#5c3d0e"
            stroke-width="0.7"
          />
          <path
            d="M799,295 C789,295 787,298 787,306 L787,322 C787,325 791,325 791,322 L791,307 C791,301 793,300 799,300 Z"
            :fill="`url(#${svgId}-brass)`"
            stroke="#5c3d0e"
            stroke-width="0.7"
          />
        </g>
      </g>

      <!-- 挑出式暖白阳光窗台板（Window Sill） -->
      <polygon points="28,560 996,560 986,580 38,580" :fill="`url(#${svgId}-sill-shadow)`" />
      <polygon points="74,518 950,518 996,544 20,544" :fill="`url(#${svgId}-sill-top)`" stroke="#d9c9b7" stroke-width="1" />
      <!-- 窗台斜射阳光亮斑 -->
      <polygon points="228,518 878,518 942,544 276,544" fill="#fffdf9" opacity="0.62" />
      <!-- 窗台前唇立体厚边 -->
      <rect x="20" y="544" width="976" height="16" rx="1.5" :fill="`url(#${svgId}-sill-lip)`" />
      <line x1="20" y1="545" x2="996" y2="545" stroke="#fffaf3" stroke-width="1.4" />
    </svg>

    <!-- 4. 左下角窗台静物：哑光奶油白圆腹陶瓶 + 盛开小白花绿枝 + 浅口石纹圆碟（独立等比 SVG，任意拉伸卡片都不变形） -->
    <svg
      class="ww-still-life"
      viewBox="0 0 220 230"
      preserveAspectRatio="xMinYMax meet"
      aria-hidden="true"
    >
      <defs>
        <radialGradient :id="`${svgId}-vase-grad`" cx="32%" cy="32%" r="68%">
          <stop offset="0%" stop-color="#fcf8f2" />
          <stop offset="48%" stop-color="#eadfce" />
          <stop offset="84%" stop-color="#c6b4a1" />
          <stop offset="100%" stop-color="#ab9783" />
        </radialGradient>
        <linearGradient :id="`${svgId}-dish-grad`" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#f6eee4" />
          <stop offset="52%" stop-color="#dfd0be" />
          <stop offset="100%" stop-color="#b5a08b" />
        </linearGradient>
        <linearGradient :id="`${svgId}-dish-inner`" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#bba690" />
          <stop offset="100%" stop-color="#eadccb" />
        </linearGradient>
      </defs>

      <!-- 花瓶与浅碟在窗台上的柔和投影 -->
      <ellipse cx="92" cy="198" rx="44" ry="7" fill="#7d6751" opacity="0.32" />
      <ellipse cx="154" cy="201" rx="42" ry="6.5" fill="#7d6751" opacity="0.28" />

      <!-- 舒展的花枝与嫩绿叶片 -->
      <g stroke="#556b3d" stroke-linecap="round" fill="none">
        <path d="M74,126 C66,96 46,68 26,44" stroke-width="2.2" />
        <path d="M76,126 C72,88 68,56 58,24" stroke-width="2" />
        <path d="M79,126 C86,92 102,62 122,36" stroke-width="2.1" />
        <path d="M81,126 C96,102 118,86 142,74" stroke-width="1.8" />
        <path d="M72,126 C54,106 34,94 16,88" stroke-width="1.8" />
      </g>

      <!-- 绿叶簇 -->
      <g fill="#6d8a47">
        <ellipse cx="42" cy="64" rx="8" ry="3.6" transform="rotate(-35 42 64)" />
        <ellipse cx="52" cy="84" rx="8.5" ry="3.8" transform="rotate(25 52 84)" />
        <ellipse cx="64" cy="48" rx="8" ry="3.5" transform="rotate(-65 64 48)" />
        <ellipse cx="74" cy="72" rx="8.5" ry="3.8" transform="rotate(42 74 72)" />
        <ellipse cx="98" cy="66" rx="8.5" ry="3.8" transform="rotate(-28 98 66)" />
        <ellipse cx="112" cy="48" rx="8" ry="3.5" transform="rotate(32 112 48)" />
        <ellipse cx="126" cy="82" rx="8.5" ry="3.6" transform="rotate(-18 126 82)" />
        <ellipse cx="32" cy="94" rx="8" ry="3.5" transform="rotate(18 32 94)" />
        <ellipse cx="88" cy="96" rx="8" ry="3.6" transform="rotate(-40 88 96)" />
      </g>
      <g fill="#88a65e">
        <ellipse cx="34" cy="52" rx="7" ry="3.2" transform="rotate(22 34 52)" />
        <ellipse cx="62" cy="34" rx="7" ry="3.2" transform="rotate(-20 62 34)" />
        <ellipse cx="94" cy="82" rx="7.5" ry="3.3" transform="rotate(28 94 82)" />
        <ellipse cx="108" cy="92" rx="7.5" ry="3.2" transform="rotate(-15 108 92)" />
        <ellipse cx="58" cy="102" rx="7.5" ry="3.4" transform="rotate(-30 58 102)" />
      </g>

      <!-- 盛开的小白花簇（五瓣暖白 + 金黄花蕊） -->
      <g>
        <g v-for="(fl, idx) in BLOSSOMS" :key="idx" :transform="`translate(${fl.x}, ${fl.y}) scale(${fl.s})`">
          <circle cx="0" cy="-5.2" r="4.4" fill="#fffdf9" />
          <circle cx="5" cy="-1.6" r="4.4" fill="#f9f4ec" />
          <circle cx="3.1" cy="4.3" r="4.4" fill="#f3ece1" />
          <circle cx="-3.1" cy="4.3" r="4.4" fill="#f7f1e7" />
          <circle cx="-5" cy="-1.6" r="4.4" fill="#fffdf9" />
          <circle cx="0" cy="0" r="2.3" fill="#e5b548" />
        </g>
      </g>

      <!-- 哑光奶油白圆腹陶瓶 -->
      <path
        d="M65,123 L89,123 L87,133 C106,142 113,162 108,181 C104,193 94,198 77,198 C60,198 50,193 46,181 C41,162 48,142 67,133 Z"
        :fill="`url(#${svgId}-vase-grad)`"
      />
      <ellipse cx="77" cy="123" rx="12" ry="3.2" fill="#d9cab8" stroke="#efe6da" stroke-width="0.8" />
      <ellipse cx="77" cy="123" rx="8.5" ry="1.9" fill="#7d6b58" opacity="0.65" />

      <!-- 陶瓶右侧浅口圆润石纹小碟 -->
      <path
        d="M110,185 C110,196 125,202 148,202 C171,202 186,196 186,185 L184,179 L112,179 Z"
        :fill="`url(#${svgId}-dish-grad)`"
      />
      <ellipse cx="148" cy="179" rx="36" ry="7.2" :fill="`url(#${svgId}-dish-inner)`" stroke="#f6eee4" stroke-width="1" />
    </svg>

    <!-- 5. 左右黄铜窗把手的快捷交互热区（点击窗把手也可直接「换一扇」） -->
    <button
      v-if="!preview"
      type="button"
      class="ww-handle-hotspot is-left"
      title="推窗换一扇风景"
      aria-label="推窗换一扇风景"
      @click="switchNext"
    />
    <button
      v-if="!preview"
      type="button"
      class="ww-handle-hotspot is-right"
      title="推窗换一扇风景"
      aria-label="推窗换一扇风景"
      @click="switchNext"
    />

    <!-- 6. 窗台嵌入式铭牌与操作栏（安静落在阳光窗台右半侧，与木窗浑然一体） -->
    <footer v-if="!preview" class="ww-sill-bar">
      <div class="ww-sill-plaque">
        <template v-if="isGallery && imageLoaded && galleryPhoto">
          <strong class="ww-plaque-title">{{ galleryPhoto.title }}</strong>
          <!-- 窄卡不挤占换窗按钮；通过原生展开控件查看完整署名和授权。 -->
          <details class="ww-gallery-credit">
            <summary class="ww-credit-summary" aria-label="图片署名与授权">
              <span class="ww-credit-inline">{{ galleryPhoto.credit }} · {{ galleryPhoto.license }}</span>
              <span class="ww-credit-compact">署名</span>
            </summary>
            <p class="ww-credit-text">{{ galleryPhoto.credit }} · {{ galleryPhoto.license }}</p>
          </details>
        </template>
        <template v-else>
          <strong class="ww-plaque-title">{{ currentScene.title }}</strong>
          <span class="ww-plaque-sub">
            {{ currentScene.location }}
            <template v-if="lastRefreshedAt && currentScene.kind !== 'livestream'">· {{ lastRefreshedAt }}</template>
          </span>
        </template>
      </div>

      <div class="ww-sill-actions">
        <span class="ww-mute-tag" :title="muted ? '默认静音' : '已开启声音'">
          {{ muted ? '🔇' : '🔊' }}
        </span>
        <button type="button" class="ww-switch-btn" @click="switchNext">
          换一扇 ↻
        </button>
        <span class="ww-counter" aria-live="polite">
          {{ sceneIndex + 1 }}/{{ filteredScenes.length }}
        </span>
        <a
          class="ww-source-link"
          :href="galleryPhoto?.sourceUrl ?? currentScene.sourceUrl"
          target="_blank"
          rel="noopener noreferrer"
          referrerpolicy="no-referrer"
          :title="`前往 ${currentScene.provider} 原站查看`"
        >
          原站 ↗
        </a>
      </div>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { uid } from '@/utils'
import { loadGalleryPhoto } from './gallery'
import {
  DEFAULT_CATEGORY,
  DEFAULT_SCENE_ID,
  WORLD_WINDOW_CATEGORIES,
  buildLivestreamEmbedUrl,
  buildSatelliteImageUrl,
  formatRefreshClock,
  getScenesByCategory,
  isValidCategory,
  isValidSceneId,
  nextScene,
  parseSavedWindowState,
  resolveScene,
  type WorldWindowCategory,
} from './model'

const BLOSSOMS = [
  { x: 26, y: 44, s: 0.92 },
  { x: 46, y: 72, s: 0.85 },
  { x: 58, y: 26, s: 0.96 },
  { x: 72, y: 56, s: 0.88 },
  { x: 86, y: 40, s: 0.82 },
  { x: 104, y: 58, s: 0.94 },
  { x: 122, y: 36, s: 0.9 },
  { x: 138, y: 74, s: 0.86 },
  { x: 20, y: 86, s: 0.84 },
  { x: 64, y: 94, s: 0.78 },
  { x: 102, y: 88, s: 0.8 },
] as const

const props = defineProps<{
  element: ComponentOptions
  componentSetting?: {
    defaultScene?: string
    defaultCategory?: WorldWindowCategory
  }
}>()

const preview = computed(() => props.element.i === 'preview-only')
// SVG 装饰只绑定当前挂载实例，避免与桌面上的其他窗景或组件库预览串用定义。
const svgId = `ww-${uid()}`
const storageKey = computed(() => `pingx-world-window-v1:${props.element.i || 'default'}`)

const configuredCategory = computed<WorldWindowCategory>(() =>
  isValidCategory(props.componentSetting?.defaultCategory)
    ? props.componentSetting!.defaultCategory
    : DEFAULT_CATEGORY,
)
const configuredSceneId = computed<string>(() =>
  isValidSceneId(props.componentSetting?.defaultScene)
    ? props.componentSetting!.defaultScene
    : DEFAULT_SCENE_ID,
)

const category = ref<WorldWindowCategory>(configuredCategory.value)
// 窄卡下拉与宽卡按钮共用切换流程，选分类时仍重置媒体并保存选择。
const categorySelection = computed({ get: () => category.value, set: selectCategory })
const sceneId = ref<string>(resolveScene(configuredSceneId.value, category.value).id)
const muted = ref(true)
const nowMs = ref(Date.now())
const manualTick = ref(0)
const imageLoaded = ref(false)
const imageFailed = ref(false)
const lastRefreshedAt = ref('')
const mounted = ref(false)
const switching = ref(false)
const galleryPhoto = ref<Awaited<ReturnType<typeof loadGalleryPhoto>> | null>(null)

const filteredScenes = computed(() => getScenesByCategory(category.value))
const currentScene = computed(() => resolveScene(sceneId.value, category.value))
const isGallery = computed(() => currentScene.value.kind === 'gallery')
const isFullDisk = computed(
  () => currentScene.value.id === 'noaa-goes19-fd' || currentScene.value.id === 'noaa-goes18-fd',
)
const galleryDay = computed(() => new Date(nowMs.value).toISOString().slice(0, 10))
const sceneIndex = computed(() => {
  const idx = filteredScenes.value.findIndex((item) => item.id === currentScene.value.id)
  return idx >= 0 ? idx : 0
})

const imageSrc = computed(() =>
  currentScene.value.kind === 'satellite'
    ? buildSatelliteImageUrl(currentScene.value, nowMs.value, manualTick.value)
    : isGallery.value ? galleryPhoto.value?.imageUrl ?? '' : '',
)

const embedSrc = computed(() =>
  currentScene.value.kind === 'livestream'
    ? buildLivestreamEmbedUrl(currentScene.value, muted.value)
    : '',
)

let refreshTimer: ReturnType<typeof setInterval> | undefined
let switchAnimTimer: ReturnType<typeof setTimeout> | undefined

function triggerSashBreeze() {
  switching.value = true
  if (switchAnimTimer) clearTimeout(switchAnimTimer)
  switchAnimTimer = setTimeout(() => {
    switching.value = false
  }, 360)
}

function persistState() {
  if (preview.value) return
  try {
    localStorage.setItem(
      storageKey.value,
      JSON.stringify({ sceneId: currentScene.value.id, category: category.value }),
    )
  } catch {
    // 浏览器禁用本地存储时保持当前会话可用。
  }
}

function restoreState() {
  if (preview.value) return
  try {
    const raw = localStorage.getItem(storageKey.value)
    if (raw) {
      const saved = parseSavedWindowState(raw)
      category.value = saved.category
      sceneId.value = saved.sceneId
      return
    }
  } catch {
    // 忽略存储读取失败，回退至组件默认配置。
  }
  category.value = configuredCategory.value
  sceneId.value = resolveScene(configuredSceneId.value, category.value).id
}

function resetMediaState() {
  muted.value = true
  manualTick.value = 0
  nowMs.value = Date.now()
}

function switchNext() {
  const next = nextScene(currentScene.value.id, category.value)
  sceneId.value = next.id
  triggerSashBreeze()
  resetMediaState()
  persistState()
}

function selectCategory(nextCat: WorldWindowCategory) {
  if (category.value === nextCat) return
  category.value = nextCat
  sceneId.value = resolveScene(sceneId.value, nextCat).id
  triggerSashBreeze()
  resetMediaState()
  persistState()
}

function refreshNow() {
  imageLoaded.value = false
  imageFailed.value = false
  nowMs.value = Date.now()
  manualTick.value += 1
}

function toggleMute() {
  muted.value = !muted.value
}

function onImageLoad() {
  imageLoaded.value = true
  imageFailed.value = false
  lastRefreshedAt.value = formatRefreshClock(Date.now())
}

function onImageError() {
  imageLoaded.value = false
  imageFailed.value = true
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible' && currentScene.value.kind !== 'livestream') {
    nowMs.value = Date.now()
  }
}

watch(imageSrc, () => {
  imageLoaded.value = false
  imageFailed.value = false
})

// 仅在打开图集窗景时请求；同一日内不随分钟计时重读图源。切换或重试会取消旧请求。
watch(
  () => mounted.value && isGallery.value ? `${currentScene.value.id}:${galleryDay.value}:${manualTick.value}` : '',
  async (key, _previous, onCleanup) => {
    galleryPhoto.value = null
    if (!key) return
    imageLoaded.value = false
    imageFailed.value = false
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    try {
      const photo = await loadGalleryPhoto(currentScene.value.id, galleryDay.value, controller.signal)
      if (!controller.signal.aborted) galleryPhoto.value = photo
    } catch {
      // 用户离开窗景不算加载失败；真正失败时沿用可重试的错误状态。
      if (!controller.signal.aborted) onImageError()
    }
  },
)

watch(configuredCategory, (nextCat) => {
  if (preview.value) return
  category.value = nextCat
  sceneId.value = resolveScene(configuredSceneId.value, nextCat).id
  resetMediaState()
})

watch(configuredSceneId, (nextId) => {
  if (preview.value) return
  const resolved = resolveScene(nextId, category.value)
  if (resolved.id !== sceneId.value) {
    sceneId.value = resolved.id
    resetMediaState()
  }
})

onMounted(() => {
  restoreState()
  if (preview.value) return
  mounted.value = true
  refreshTimer = setInterval(() => {
    if (currentScene.value.kind !== 'livestream') {
      nowMs.value = Date.now()
    }
  }, 60_000)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  if (refreshTimer) clearInterval(refreshTimer)
  if (switchAnimTimer) clearTimeout(switchAnimTimer)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<style lang="scss" scoped>
.world-window {
  position: relative;
  height: 100%;
  width: 100%;
  /* 手机流式布局没有指定高度，按原窗框比例撑开；定高的桌面卡片保持原尺寸。 */
  aspect-ratio: 1024 / 614;
  box-sizing: border-box;
  border-radius: inherit;
  overflow: hidden;
  user-select: none;
  background: #dfd1c1;
  color: #4a3b2c;
  container-type: inline-size;
}

.ww-wall-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
  z-index: 0;
}

/* 对应 1024×614 坐标中 (134, 62) → (890, 494) 的窗洞净开口 */
.ww-opening {
  position: absolute;
  left: 13.08%;
  top: 10.1%;
  width: 73.84%;
  height: 70.36%;
  overflow: hidden;
  background: radial-gradient(circle at 50% 42%, #16243d 0%, #060b16 100%);
  z-index: 1;

  &.is-full-disk {
    background:
      radial-gradient(1.2px 1.2px at 18% 24%, rgba(255, 255, 255, 0.55), transparent),
      radial-gradient(1px 1px at 82% 19%, rgba(255, 255, 255, 0.48), transparent),
      radial-gradient(1.2px 1.2px at 76% 74%, rgba(255, 255, 255, 0.42), transparent),
      radial-gradient(1px 1px at 24% 78%, rgba(255, 255, 255, 0.38), transparent),
      radial-gradient(circle at 50% 50%, #101c33 0%, #04070f 100%);
  }
}

.ww-sunset-preview {
  width: 100%;
  height: 100%;
  display: block;
}

.ww-image {
  width: 100%;
  height: 100%;
  object-fit: contain;
  opacity: 0;
  transition: opacity 0.32s ease;

  &.is-cover {
    object-fit: cover;
  }

  &.is-loaded {
    opacity: 1;
  }
}

.ww-frame {
  width: 100%;
  height: 100%;
  border: 0;
  display: block;
  background: #0a101d;
}

/* 控制条位于窗框前方，空白处不挡直播播放器。 */
.ww-floating-hud {
  position: absolute;
  top: calc(10.1% + 8px);
  left: 22%;
  right: 22%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  opacity: 0;
  transform: translateY(-3px);
  transition: opacity 0.2s ease, transform 0.2s ease;
  z-index: 4;
  pointer-events: none;

  > * {
    pointer-events: var(--ww-control-pointer, none);
  }
}

.world-window:hover .ww-floating-hud,
.world-window:focus-within .ww-floating-hud {
  opacity: 1;
  transform: translateY(0);
  --ww-control-pointer: auto;
}

@media (hover: none) {
  .ww-floating-hud {
    opacity: 0.92;
    transform: none;
    --ww-control-pointer: auto;
  }
}

.ww-tabs {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 999px;
  background: rgba(247, 239, 230, 0.84);
  border: 1px solid rgba(255, 252, 247, 0.72);
  box-shadow: 0 4px 14px rgba(32, 22, 12, 0.22);
  backdrop-filter: blur(8px);
}

.ww-tab {
  padding: 3px 8px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: #5f4d3b;
  font-size: 11px;
  line-height: 1.3;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.16s ease, color 0.16s ease;

  &:hover {
    color: #2f2318;
    background: rgba(212, 193, 171, 0.42);
  }

  &.is-active {
    background: #6f553b;
    color: #fffaf3;
    font-weight: 600;
  }

  &:focus-visible {
    outline: 2px solid #b68432;
    outline-offset: 1px;
  }
}

.ww-category-select,
.ww-hud-btn {
  padding: 4px 9px;
  border-radius: 999px;
  border: 1px solid rgba(255, 252, 247, 0.72);
  background: rgba(247, 239, 230, 0.84);
  color: #4e3d2c;
  font-size: 11px;
  line-height: 1.3;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  box-shadow: 0 4px 12px rgba(32, 22, 12, 0.2);
  backdrop-filter: blur(8px);

  &:hover {
    background: rgba(255, 250, 244, 0.96);
  }

  &:focus-visible {
    outline: 2px solid #b68432;
    outline-offset: 1px;
  }
}

.ww-category-select {
  display: none;
  min-width: 0;
}

.ww-hud-btn {
  flex-shrink: 0;
}

.ww-overlay-state {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 16px 18%;
  text-align: center;
  font-size: 12px;
  color: #f5ede3;
  background: rgba(12, 18, 30, 0.62);
}

.ww-spinner {
  width: 18px;
  height: 18px;
  border-radius: 999px;
  border: 2px solid rgba(245, 237, 227, 0.3);
  border-top-color: #f3d592;
  animation: ww-spin 0.9s linear infinite;
}

@keyframes ww-spin {
  to {
    transform: rotate(360deg);
  }
}

.ww-error-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: #fffaf3;
}

.ww-error-desc {
  margin: 0;
  font-size: 11px;
  line-height: 1.5;
  color: #dfd2c3;
}

.ww-error-actions {
  display: flex;
  gap: 8px;
  margin-top: 4px;
}

.ww-mini-btn {
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid rgba(245, 237, 227, 0.45);
  background: rgba(54, 42, 30, 0.78);
  color: #fffaf3;
  font-size: 11px;
  cursor: pointer;

  &.is-primary {
    background: #b68432;
    border-color: #f0d08a;
    color: #fffdf9;
    font-weight: 600;
  }
}

/* 欧式窗套、双扇六格平开窗与窗台前景层 */
.ww-frame-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
  z-index: 2;
}

.ww-sash-left,
.ww-sash-right {
  transition: transform 0.34s cubic-bezier(0.22, 1, 0.36, 1);
}

.ww-sash-left {
  transform-origin: 138px 277px;
}

.ww-sash-right {
  transform-origin: 886px 277px;
}

.world-window.is-switching .ww-sash-left {
  transform: scaleX(1.09);
}

.world-window.is-switching .ww-sash-right {
  transform: scaleX(1.09);
}

/* 左下角等比白陶花瓶与浅口石纹圆碟 */
.ww-still-life {
  position: absolute;
  left: 1.6%;
  bottom: 7.2%;
  height: 44%;
  width: auto;
  max-width: 34%;
  pointer-events: none;
  z-index: 3;
}

/* 左右黄铜窗把手隐形点击热区 */
.ww-handle-hotspot {
  position: absolute;
  top: 44%;
  width: 4.2%;
  min-width: 18px;
  height: 12%;
  min-height: 28px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  cursor: pointer;
  z-index: 4;

  &.is-left {
    left: 19.8%;
  }

  &.is-right {
    right: 19.8%;
  }

  &:focus-visible {
    outline: 2px solid #b68432;
    outline-offset: 2px;
  }
}

/* 阳光窗台上的嵌入式铭牌与操作按钮 */
.ww-sill-bar {
  position: absolute;
  left: 21%;
  right: 3.5%;
  bottom: 1.2%;
  height: 11.5%;
  min-height: 26px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  z-index: 4;
}

.ww-sill-plaque {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
}

.ww-plaque-title,
.ww-plaque-sub,
.ww-credit-summary {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ww-plaque-title {
  font-size: 11.5px;
  font-weight: 600;
  color: #53412f;
}

.ww-plaque-sub,
.ww-credit-summary {
  font-size: 10.5px;
  color: #7d6852;
}

.ww-gallery-credit {
  min-width: 0;
}

.ww-credit-summary {
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid #b68432;
    outline-offset: 1px;
  }
}

.ww-credit-compact {
  display: none;
}

.ww-credit-text {
  position: absolute;
  inset-inline: 0;
  bottom: calc(100% + 4px);
  box-sizing: border-box;
  max-height: 6rem;
  margin: 0;
  padding: 8px 10px;
  border: 1px solid #d9c5ac;
  border-radius: 8px;
  background: #faf3ea;
  color: #53412f;
  font-size: 12px;
  line-height: 1.45;
  overflow: auto;
  overflow-wrap: anywhere;
  z-index: 1;
}

.ww-sill-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.ww-mute-tag {
  font-size: 11px;
  line-height: 1;
  opacity: 0.78;
}

.ww-switch-btn {
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid #c4a474;
  background: linear-gradient(180deg, #fdf8f0 0%, #eadbc7 100%);
  color: #4f3b27;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.35;
  white-space: nowrap;
  cursor: pointer;
  box-shadow: 0 1px 3px rgba(92, 66, 36, 0.18);
  transition: background 0.16s ease, border-color 0.16s ease, transform 0.12s ease;

  &:hover {
    border-color: #b08338;
    background: linear-gradient(180deg, #fffdf9 0%, #f2e5d4 100%);
  }

  &:active {
    transform: translateY(0.5px);
  }

  &:focus-visible {
    outline: 2px solid #b68432;
    outline-offset: 1px;
  }
}

.ww-counter {
  font-size: 10.5px;
  color: #7b6650;
  font-variant-numeric: tabular-nums;
}

.ww-source-link {
  font-size: 10.5px;
  font-weight: 500;
  color: #6b5033;
  text-decoration: none;
  white-space: nowrap;
  padding: 2px 5px;
  border-radius: 6px;

  &:hover {
    color: #3f2c19;
    background: rgba(182, 132, 50, 0.14);
  }

  &:focus-visible {
    outline: 2px solid #b68432;
    outline-offset: 1px;
  }
}

/* 并排分类只用于宽卡；窄卡常显紧凑控件，不依赖悬停。 */
@container (max-width: 540px) {
  .ww-floating-hud {
    top: calc(10.1% + 6px);
    left: 17%;
    right: 17%;
    opacity: 1;
    transform: none;
    --ww-control-pointer: auto;
  }

  .ww-tabs,
  .ww-credit-inline {
    display: none;
  }

  .ww-category-select,
  .ww-hud-btn {
    min-height: 34px;
    font-size: 12px;
  }

  .ww-category-select {
    display: block;
  }

  .ww-gallery-credit {
    flex-shrink: 0;
  }

  .ww-credit-summary {
    padding: 6px 2px;
  }

  .ww-credit-compact {
    display: inline;
  }
}

@container (max-width: 380px) {
  .ww-plaque-sub,
  .ww-counter {
    display: none;
  }
}
</style>
