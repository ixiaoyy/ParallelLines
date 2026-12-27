<script setup lang="ts">
// 招牌随结果换字，其他场景始终沿用同一座码头。
defineProps<{ sign?:string }>();
</script>

<template>
  <svg viewBox="0 0 360 345" aria-hidden="true" class="shop-picture">
    <defs>
      <linearGradient id="night-bay" x1="0" x2="0" y1="0" y2="1">
        <stop stop-color="#193553"/><stop offset="1" stop-color="#558a9b"/>
      </linearGradient>
      <radialGradient id="shop-glow">
        <stop stop-color="#ffe789" stop-opacity=".6"/><stop offset="1" stop-color="#ffd38a" stop-opacity="0"/>
      </radialGradient>
      <pattern id="shop-shingles" patternUnits="userSpaceOnUse" width="14" height="9">
        <path d="M0 0Q7 8 14 0" stroke="#61838d" stroke-width="1.5" fill="none"/>
      </pattern>
    </defs>
    <path fill="url(#night-bay)" d="M0 0H360V260H0z"/>
    <circle cx="81" cy="55" r="67" fill="url(#shop-glow)" opacity=".48"/>
    <path fill="#ffedbf" d="M92 25a31 31 0 1 0 19 47 33 33 0 0 1-19-47Z"/>
    <g fill="#ffe2ac">
      <path d="M160 20l2 8 7 2-7 2-2 8-2-8-7-2 7-2ZM294 66l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/>
      <circle cx="36" cy="114" r="2"/><circle cx="260" cy="19" r="1.6"/><circle cx="315" cy="45" r="2"/>
      <circle cx="119" cy="94" r="1.5"/><circle cx="181" cy="62" r="1.5"/>
    </g>
    <g fill="#86b6be" opacity=".55">
      <path d="M0 95h85Q71 83 62 87 50 75 36 86L0 88Z M245 99h115V86l-24 4q-23-17-42 3Z"/>
    </g>
    <path fill="#325d70" d="M0 191l33-25 21 23 24-12 26 34 125-1 73-34 25 8 33-21v88H0Z"/>
    <path fill="#244059" d="M0 218h9v-24l13-9 17 10v19h10v-8l14-10 20 15v17h216v-23l12-11 16 12v12h8v-29l14-10 11 8v68H0Z"/>
    <path stroke="#eaad75" stroke-width="5" stroke-dasharray="4 7" d="M15 205h17m278 6h10m21-11h15"/>
    <path fill="#23526a" d="M0 242h360v103H0z"/>
    <path fill="none" stroke="#63969e" stroke-width="2.5" stroke-linecap="round"
      d="M6 258h36m-17 11h38m227-6h56m-32 26h41M9 305h52m-31 5h53m213 14h38M109 332h34m92-4h28"/>
    <g stroke="#132f49" stroke-width="4" stroke-linejoin="round">
      <path fill="#bd6347" d="M240 123V68h28v65zM235 62h37v10h-37Z"/>
      <path fill="#c16b49" d="M265 147h32v130h-32Z"/>
      <path fill="#ffcd89" d="M83 274V149H271v125Z"/>
      <path fill="#304f67" d="M65 152l69-67h104l70 67Z"/>
      <path fill="url(#shop-shingles)" d="M65 152l69-67h104l70 67Z"/>
      <path fill="#783e38" d="M113 79h133l6 10H107Z"/>
      <path fill="#496570" d="M98 196h107v61H98zM217 191h43v83h-43Z"/>
      <path fill="#ffdf90" d="M105 201h93v48h-93zM224 199h29v42h-29Z"/>
      <path d="M137 202v46m30-46v46m-61-27h91m27-5h28" fill="none" stroke="#955347" stroke-width="3"/>
      <path fill="#a35b41" d="M65 269h233v11H65Z"/>
      <path fill="#e58559" d="M80 153h194l12 27q-7 16-22 5-10 11-22 0-11 11-22 0-12 11-22 0-11 11-22 0-12 11-22 0-11 11-22 0-11 11-22 0-11 11-22 0-16 10-21-6Z"/>
    </g>
    <path fill="#ffe3ad" d="M99 154h19l-8 30q-11 10-21 0Zm39 0h19l-3 30q-10 10-21 0Zm39 0h19l2 30q-11 10-21 0Zm39 0h19l7 30q-10 10-22 0Zm39 0h18l11 25q-6 13-20 5Z"/>
    <rect x="129" y="103" width="95" height="39" rx="6" fill="#ffe1a5" stroke="#653d38" stroke-width="4"/>
    <text x="177" y="131" font-size="23" font-weight="800" text-anchor="middle" fill="#573532" letter-spacing="4">{{ sign || '雾港' }}</text>
    <circle cx="249" cy="253" r="3" fill="#ffda8e"/>
    <g fill="#a45545">
      <path d="M109 249v-10l5-3v-7h7v7l5 3v10Zm37 0v-17h13v17Zm27 0v-8h18v8Z"/>
      <path d="M286 230h21l-4 36h-14Z"/>
    </g>
    <path fill="#70a794" d="M295 233q-25-8-21-30 13 5 19 19-5-24 6-33 8 16-1 34 7-15 20-14-4 18-23 24Z"/>
    <g stroke="#162f43" stroke-width="5">
      <path fill="none" d="M34 275V154l6-6h31m-12 1v19"/>
      <path fill="#ffc464" d="M47 169h24l-4 24H51Z"/>
      <path fill="#713f38" d="M11 274h335v12H11zM29 286h12v19H29zm245 0h13v23h-13zm44 0h10v12h-10Z"/>
    </g>
    <circle cx="59" cy="181" r="43" fill="url(#shop-glow)"/>
    <path fill="none" stroke="#f1ad71" stroke-width="3" stroke-linecap="round"
      d="M70 294h32m-16 7h53m23-6h56m12 0h23m-68 11h62m-143 5h52m17 8h40m-67 7h20"/>
  </svg>
</template>
