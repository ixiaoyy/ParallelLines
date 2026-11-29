<script setup lang="ts">
import { ref } from "vue";
import { exportPersonalLibrarySnapshot } from "@/features/catalog/personalLibrary";
const notice = ref("");
function exportLibrary(): void {
  try {
    const contents = exportPersonalLibrarySnapshot();
    const url = URL.createObjectURL(new Blob([contents], { type: "application/json;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "parallellines-game-library.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice.value = "已生成文件。到新站选择「想玩」或「最近打开」，再导入清单。";
  } catch {
    notice.value = "无法读取原清单。请在原来的浏览器中重试，保留原数据。";
  }
}
</script>

<template>
  <main class="game-library-transfer">
    <h1>迁移游戏清单</h1>
    <p>在保存清单的原浏览器中打开此页。导出本机「想玩」和「最近打开」，不上传文件，也不删除旧记录。</p>
    <button type="button" @click="exportLibrary">导出旧站清单（JSON）</button>
    <p role="status">{{ notice }}</p>
    <p>只会导出当前浏览器中保存的清单。导入时与目标浏览器的清单合并，不会覆盖整份清单。</p>
    <p><a href="https://games.pingxingxian.space/">前往新游戏站导入</a></p>
  </main>
</template>

<style scoped>
.game-library-transfer { max-width: 40rem; margin: 2rem auto; padding: 0 1rem; }
.game-library-transfer button { cursor: pointer; font: inherit; padding: .5rem .75rem; }
</style>
