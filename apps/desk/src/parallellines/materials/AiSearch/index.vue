<template>
  <div
    class="ai-search-wrapper"
    :style="{
      padding: (componentSetting.padding ?? 8) + 'px',
      color: componentSetting.textColor || '#f8fafc'
    }"
  >
    <div ref="searchContent" class="ai-search-container" :style="{ maxWidth: `${componentSetting.maxWidth || 680}px` }">
      <!-- 一键切换引擎图标栏（AI / 谷歌 / 百度 / Bing / GitHub） -->
      <div class="engine-tabs">
        <button
          v-for="engine in engines"
          :key="engine.id"
          type="button"
          class="engine-tab"
          :class="{ active: activeMode === engine.id }"
          :title="`切换到 ${engine.label}`"
          @click="handleEngineTabClick(engine.id)"
        >
          <span class="engine-dot" :style="{ background: engine.color }">{{ engine.short }}</span>
          <span class="engine-tab-label">{{ engine.label }}</span>
        </button>
      </div>

      <div class="search-composer-anchor" :data-floating-open="floatingPanelOpen ? 'true' : undefined">
      <!-- 附件和听写是草稿，不随粘贴触发识别或请求。 -->
      <div class="search-composer" @dragover.prevent @drop="drop">
        <section v-if="screenshotFile" class="attachment-draft" aria-label="图片草稿">
          <div class="attachment-heading">
            <img v-if="imagePreview" :src="imagePreview" alt="已添加的图片预览" class="attachment-thumb">
            <div class="attachment-copy">
              <strong>{{ ocrBusy ? '正在本机处理…' : hasOcrText ? '已提取文字' : '图片已添加' }}</strong>
              <small>{{ hasOcrText ? '发送时只会附上识别文字' : canAskImage ? '仅在本机预览 · 提交后用账号额度按图搜索' : '仅在本机预览 · 登录且有可用看图模型后可按图搜索' }}</small>
            </div>
            <button type="button" class="media-btn attachment-remove" :disabled="aiPending" @click="clearOcr">
              {{ ocrBusy ? '取消处理' : '移除' }}
            </button>
          </div>
          <div v-if="!ocrBusy" class="attachment-actions">
            <button type="button" class="media-btn" :disabled="aiPending || listening"
              @click="extractScreenshotText">{{ hasOcrText ? '重新取字' : '图转文字' }}</button>
            <button type="button" class="media-btn" :disabled="aiPending || listening"
              @click="convertScreenshot">{{ screenshotTable ? '查看表格' : '转表格' }}</button>
            <button type="button" class="media-btn" :disabled="aiPending || listening || preparingImage"
              @click="convertScreenshotDocument">{{ screenshotDocument ? '查看文档' : '转文档' }}</button>
            <TodoDraftDialog :source="screenshotForTodo"
              :disabled="aiPending || listening || preparingImage" />
          </div>
          <label v-if="!ocrBusy && hasOcrText" class="ocr-label">
            图片文字 · 可编辑
            <textarea v-model="ocrText" :disabled="aiPending" rows="2" class="ocr-text"
              @keydown.stop @paste.stop />
          </label>
        </section>
        <section v-if="voiceDraft !== null" class="voice-draft" aria-label="听写草稿">
          <label>听写结果 · 可编辑
            <textarea v-model="voiceDraft" rows="2" class="ocr-text" @keydown.stop />
          </label>
          <div class="attachment-actions">
            <button type="button" class="media-btn" @click="useVoiceDraft" :disabled="!voiceDraft.trim()">填入搜索框</button>
            <button type="button" class="media-btn" @click="discardVoiceDraft">丢弃</button>
          </div>
        </section>
      <!-- 主搜索 / AI 聊天框 -->
      <div class="search-bar" :class="{ 'is-ai-mode': activeMode === 'ai' }">
        <span class="engine-badge-left" :style="{ background: currentEngine.color }">
          {{ currentEngine.short }}
        </span>

        <input
          ref="inputRef"
          v-model="queryText"
          type="text"
          class="search-input"
          :placeholder="
            activeMode === 'ai'
              ? (followUp ? '继续追问' : '搜工具、书签，或输入算式')
              : `在 ${currentEngine.label} 中搜索…`
          "
          @paste="pasteWeb($event) || onPasteImage($event)"
          @focus="handleInputFocus" @blur="handleInputBlur"
          @keydown.down.prevent.stop="moveResultSelection(1)" @keydown.up.prevent.stop="moveResultSelection(-1)"
          @keydown.esc.stop="clearResultSelection" @keydown.enter.stop="onSearchEnter"
          @keydown.alt.right.prevent.stop="cycleEngine"
          @keydown.stop
        >

        <button
          v-if="queryText.trim()"
          type="button"
          class="icon-action-btn"
          title="清空"
          @click="queryText = ''"
        >
          ×
        </button>

        <button
          v-if="queryText.trim() && activeMode === 'ai'"
          type="button"
          class="icon-action-btn"
          title="将当前指令保存为下方快捷图标"
          @click="openAddShortcutWithCurrentQuery"
        >
          ＋
        </button>

        <button
          type="button"
          class="submit-btn"
          :class="{ 'is-ai': activeMode === 'ai' }"
          :disabled="preparingImage || listening || ((activeMode === 'ai' || tablePrompt || !!documentPrompt) && (aiPending || ocrBusy))"
          @click="handleSubmit()"
        >
          {{ documentPrompt ? '转文档' : screenshotFile && !hasOcrText && canAskImage ? '按图问 AI' : tablePrompt ? '转表格' : quickTranslationIntent ? '核对翻译' : catalogWork ? '开始对话' : miniIntent ? '创建小应用' : recommendationRequest ? '找入口' : fileIntent ? fileIntent.labels.button : quickAnswer ? '查看结果' : weatherIntent ? '查天气' : exactEntry ? '查看入口' : activeMode === 'ai' ? '问 AI' : `${currentEngine.label}搜` }}
        </button>

        <button
          type="button"
          class="icon-action-btn settings-btn"
          title="搜索与快捷图标设置"
          @click.stop="showSettingsDialog = true"
        >
          ⚙
        </button>
      </div>

        <div v-if="element?.i !== 'preview-only'" class="media-input-row">
          <button v-if="activeMode === 'ai' && canUseDirectResult && voiceDraft === null" ref="quickTranslationButton"
            type="button" class="media-btn" :aria-expanded="!!quickTranslation"
            :disabled="aiPending || ocrBusy || preparingImage"
            @click="quickTranslation ? closeQuickTranslation() : openQuickTranslation()">随手翻</button>
          <label v-if="activeMode === 'ai' && canUseDirectResult && voiceDraft === null"
            class="media-btn add-files">
            添加文件
            <input type="file" aria-label="添加文件" multiple :disabled="aiPending || ocrBusy || preparingImage" @change="attach">
          </label>
          <button v-if="activeMode === 'ai' && canUseDirectResult && voiceDraft === null" type="button"
            class="media-btn" :disabled="aiPending || ocrBusy || preparingImage || listening" @click="openFolder(queryText)">选择文件夹</button>
          <button v-if="activeMode === 'ai' && canUseDirectResult && voiceDraft === null" type="button"
            data-px-receive class="media-btn" :disabled="aiPending || ocrBusy || preparingImage || listening"
            @click="receiveWeb"><span class="px-installed">接收网页</span><span class="px-manual">粘贴网页</span></button>
          <button v-if="activeMode === 'ai' && canUseDirectResult && voiceDraft === null && (queryText.length>=800 || /https?:\/\//i.test(queryText))" type="button"
            class="media-btn" :disabled="aiPending || ocrBusy || preparingImage || listening" @click="readWeb">{{ /https?:\/\//i.test(queryText)?'读取网页':'作为材料' }}</button>
          <input ref="imagePicker" type="file" accept="image/png,image/jpeg,image/webp,image/bmp" hidden @change="onImageFile">
          <button type="button" class="media-btn" :disabled="aiPending || ocrBusy || listening"
            @click="imagePicker?.click()">添加图片</button>
          <button type="button" class="media-btn" :disabled="aiPending || ocrBusy || voiceDraft !== null"
            :aria-expanded="showVoiceHelp" @click="toggleVoice">{{ listening ? '停止听写' : '语音听写' }}</button>
        </div>
        <div v-if="mediaStatus" class="media-status" role="status">{{ mediaStatus }}</div>
        <div v-if="showVoiceHelp" class="voice-help">
          音频可能由浏览器的语音服务处理，只生成待确认文字，不会自动搜索。
          <div class="attachment-actions">
            <button type="button" class="media-btn" @click="startVoice">开始听写</button>
            <button type="button" class="media-btn" @click="showVoiceHelp = false">取消</button>
          </div>
        </div>
      </div>

      <div v-if="floatingPanelOpen" class="search-floating-layer">
        <QuickTranslation v-if="quickTranslation" :key="quickTranslation.id" :initial="quickTranslation" @close="closeQuickTranslation" />
        <CatalogRecommendations v-else-if="catalogRecommendation" :result="catalogRecommendation"
          @edit="closeFilePlan" @retry="retryCatalog" @follow="handleResultClick" />
        <section v-else-if="fileTask" class="direct-search-result file-result" :aria-label="fileTask.labels.label">
          <div class="file-summary" role="status">
            <svg class="file-symbol" viewBox="0 0 24 24" aria-hidden="true">
              <path v-if="fileTask.tool === 'translation'" d="M3 5h12M9 2v3m4 0c-1 5-4.5 9-10 12M5 9c1.4 2.6 3.3 4.4 6 6m1 6 5-12 5 12m-8-4h6" />
              <path v-else d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Zm0 0v6h6M8 13h8m-8 4h5" />
            </svg>
            <div>
              <strong>{{ fileTask.title }}</strong>
              <span v-if="fileTask.kind === 'clarify'">{{ fileTask.message }}</span>
              <span v-else-if="fileTask.tool === 'pdf'">{{ fileTask.pages ? '提取页码：' + fileTask.pages : '按文件列表从上到下合并，可调整顺序。' }}</span>
              <span v-else-if="fileTask.tool === 'image'">每张 ≤ {{ fileTask.bytes.toLocaleString('zh-CN') }} 字节 · {{ fileTask.format === 'keep' ? '保留原格式' : fileTask.format === 'webp' ? 'WebP' : fileTask.format.toUpperCase() }}</span>
              <span v-else>{{ fileTask.detail }}</span>
            </div>
          </div>
          <div v-if="fileTask.kind === 'ready'" class="file-note">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v5m0-9v.5" />
            </svg>
            <span v-if="fileTask.tool === 'translation'">原件在本机读取，排版导出免费。AI 翻译使用本人额度，发送所选原文前需再次确认。</span>
            <span v-else-if="fileTask.tool === 'productPhotos'">先排主图和详情图，再核对画布和文件名。原图不上网。</span>
            <span v-else-if="fileTask.tool === 'cutout'">原图不上网。自动模型未就绪时可用纯色清除或画笔。</span>
            <span v-else-if="fileTask.tool === 'resize'">核对目标后手动开始。保留原图，逐张查看实际像素与大小。</span>
            <span v-else-if="fileTask.tool === 'resumeFit'">只在本机使用简历和岗位要求。原件不变，不评分，不调用模型。</span>
            <span v-else-if="fileTask.tool === 'study'">原件在本机读取。每批明确确认发送范围与本人额度，只导出已对照原文的要点。</span>
            <span v-else-if="fileTask.tool === 'docFields'">文件在浏览器内读取。核对原文位置、缺失项和不同候选后再导出 Excel。</span>
            <span v-else-if="fileTask.tool === 'monthly'">在工具箱选 Excel 或 CSV，下载含图表和公式的报告。AI 解读需另行确认并使用本人额度。</span>
            <span v-else-if="fileTask.tool === 'fields'">到工具箱查看提取规则和示例，再粘贴原文。缺失和解析失败会分别标明。</span>
            <span v-else-if="fileTask.tool === 'list'">在工具箱粘贴两列名单，查看交集、各自独有项及重复项。只传匹配选项，不传名单。</span>
            <span v-else-if="fileTask.tool === 'sheetReconcile'">文件仅在工具箱本地处理，不上传、不扣费；检查结果后可手动导出 Excel 明细。</span>
            <span v-else-if="fileTask.tool === 'sheet'">在工具箱选择 Excel 或 CSV，核对列映射和冲突后导出。文件只在本机处理。</span>
            <span v-else-if="fileTask.tool === 'pdf'"><template v-if="fileTask.pages">按原文档顺序去重。若未预填，请在工具箱手动输入上述页码。</template>选好文件并核对后再导出，原件留在本机。</span>
            <span v-else>长边最多 {{ fileTask.edge }} 像素，压缩时可能继续缩小。在文件处理中心添加图片后，可直接修改要求。</span>
          </div>
          <div class="file-actions">
            <button type="button" @click="closeFilePlan">{{ fileTask.kind === 'ready' ? '修改指令' : '返回修改' }}</button>
            <a v-if="fileTask.kind === 'ready'" :href="fileTask.href" target="_blank" rel="noopener noreferrer"
              :aria-label="fileTask.labels.link + ' ↗'">
              {{ fileTask.labels.link }}
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 18 6M7 6h11v11" /></svg>
            </a>
          </div>
        </section>
        <section v-else-if="quickVisible && quickAnswer" class="direct-search-result" aria-label="本机计算结果">
          <div role="status">
            <span class="direct-detail">{{ quickAnswer.detail }}</span>
            <strong>{{ quickAnswer.value }}</strong>
          </div>
          <button type="button" class="mini-btn" @click="copyQuickAnswer">{{ quickCopyLabel }}</button>
        </section>
        <SearchWeatherResult v-else-if="weatherRequest" :request="weatherRequest" />

        <!-- 目录和本人书签只在页面内匹配，链接须由用户主动打开。 -->
        <div v-else-if="showEntryDropdown" class="shortcut-search-region">
          <ul ref="entryList" class="tool-search-results" aria-label="入口搜索结果">
            <li v-for="(entry, index) in displayedResults" :key="entry.url">
              <a :href="entry.url" :title="entry.title" target="_blank" rel="noopener noreferrer" :class="{ 'is-selected': index === activeResultIndex }" @mousedown.prevent @click.stop="handleResultClick(entry)">
                <span class="shortcut-result-title">{{ entry.title }}</span>
                <span class="shortcut-result-meta">
                  <span v-if="entry.badge" class="entry-source">{{ entry.badge }}</span>
                  <span aria-hidden="true">↗</span>
                </span>
              </a>
            </li>
          </ul>
          <button v-if="showingRecentLinks" type="button" class="catalog-search-note catalog-search-retry" @mousedown.prevent @click="handleClearRecent">清空最近访问</button>
        </div>

        <!-- AI 回答输出面板 -->
        <transition name="ai-fade">
          <div v-if="aiResponseVisible" class="ai-result-card">
            <div class="ai-result-header">
              <div class="ai-result-title">
                <span class="ai-spark">✦</span>
                <span>AI 回答</span>
              </div>
              <div class="ai-result-actions">
                <button v-if="aiPending" type="button" class="mini-btn" @click="stopAi">停止</button>
                <button v-if="aiAnswer && !aiPending" type="button" class="mini-btn" @click="copyAiResult">复制</button>
                <button v-if="aiComplete" type="button" class="mini-btn" @click="startFollowUp">追问</button>
                <a
                  class="mini-btn primary"
                  :href="chatDeepLink"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  打开 Chat ↗
                </a>
                <button v-if="!aiPending" type="button" class="mini-btn" @click="aiResponseVisible = false">收起</button>
              </div>
            </div>
            <div v-if="aiAnswer" class="ai-result-body" tabindex="0">{{ aiAnswer }}</div>
            <div v-if="aiStatus" class="ai-result-prompt" role="status">{{ aiStatus }}</div>
          </div>
        </transition>
      </div>
      </div>

      <ScreenshotTableDialog v-if="screenshotTable && screenshotFile" :file="screenshotFile"
        :result="screenshotTable" :open="tableOpen" @close="tableOpen = false" />
      <ScreenshotDocumentDialog v-if="screenshotDocument && screenshotFile" :file="screenshotFile"
        :result="screenshotDocument" :open="documentOpen" :is-current="isCurrentScreenshot" @close="documentOpen = false" />

      <!-- 下方可拖拽、可删除、可设置的快捷图标栏（弹层打开时保持占位隐藏，避免整页布局跳动） -->
      <div ref="shortcutBar" v-show="!screenshotFile && voiceDraft === null && !showVoiceHelp && !preparingImage" class="shortcut-bar" :class="{ 'is-floating-covered': floatingPanelOpen }">
        <draggable
          v-model="shortcuts"
          item-key="id"
          class="shortcut-list"
          :animation="180"
          ghost-class="shortcut-ghost"
          @end="persistShortcuts"
        >
          <template #item="{ element: item }">
            <div class="shortcut-chip" :title="item.prompt">
              <button
                type="button"
                class="shortcut-main"
                @click="triggerShortcut(item)"
              >
                <span class="shortcut-icon" :style="{ background: item.color || '#ef4444' }">
                  {{ item.icon || item.name.slice(0, 1) }}
                </span>
                <span class="shortcut-label">{{ item.name }}</span>
              </button>
              <div class="shortcut-ops">
                <button
                  type="button"
                  class="op-btn"
                  title="编辑快捷图标"
                  @click.stop="openEditShortcut(item)"
                >
                  ✎
                </button>
                <button
                  type="button"
                  class="op-btn danger"
                  title="删除快捷图标"
                  @click.stop="removeShortcut(item.id)"
                >
                  ×
                </button>
              </div>
            </div>
          </template>
        </draggable>

        <button
          type="button"
          class="add-shortcut-btn"
          title="新增 AI 快捷图标"
          @click="openAddShortcut"
        >
          ＋ 添加
        </button>
      </div>
    </div>

    <Teleport to="body">
      <dialog ref="aiLoginDialog" class="ai-auth-dialog" aria-label="登录后使用 AI" @close="aiLoginVisible = false">
        <h2>登录后使用 AI</h2>
        <form method="dialog" class="ai-auth-actions">
          <button class="mini-btn">取消</button>
          <button type="button" class="mini-btn" @click="goToAuth(true)">注册</button>
          <button type="button" class="mini-btn primary" autofocus @click="goToAuth(false)">登录</button>
        </form>
      </dialog>
    </Teleport>

    <!-- 快捷图标新增/编辑弹窗 -->
    <easy-dialog
      v-model="shortcutDialogVisible"
      :title="editingShortcutId ? '编辑快捷图标' : '新增快捷图标'"
      width="min(440px, 94vw)"
      height="min(460px, 88vh)"
    >
      <el-form label-position="top" class="shortcut-form">
        <el-form-item label="图标名称">
          <el-input v-model="shortcutForm.name" placeholder="例如：微博热搜" />
        </el-form-item>
        <div class="form-two-col">
          <el-form-item label="图标字符 / Emoji">
            <el-input v-model="shortcutForm.icon" maxlength="2" placeholder="微 / 🔥" />
          </el-form-item>
          <el-form-item label="图标底色">
            <el-color-picker v-model="shortcutForm.color" />
          </el-form-item>
        </div>
        <el-form-item label="点击后发送/填入的 AI 指令">
          <el-input
            v-model="shortcutForm.prompt"
            type="textarea"
            :rows="3"
            placeholder="例如：帮我整理一下最近3小时的微博热搜，按事件热度与核心摘要分点列出"
          />
        </el-form-item>
        <el-form-item label="点击行为">
          <el-radio-group v-model="shortcutForm.autoSend">
            <el-radio :label="true">填入并直接输出 AI 内容</el-radio>
            <el-radio :label="false">仅填入输入框等待补充</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <div style="text-align: right; padding: 10px 12px">
          <button type="button" class="btn" @click="shortcutDialogVisible = false">取消</button>
          <button type="button" class="btn btn-primary" @click="saveShortcutForm">保存</button>
        </div>
      </template>
    </easy-dialog>

    <Teleport to="body">
      <FolderPicker v-if="folder" :open="folder" @added="acceptFolder" @close="folder = undefined" />
      <ActionDialog v-if="conversation" :web-input="conversation.web" :receive="conversation.receive" :rule="conversation.rule" :initial="conversation.goal" :owner="conversation.owner"
        :files="conversation.files" :send="conversation.send" @close="conversation = undefined" />
      <MiniAppDialog v-if="miniAppRequest" :initial="miniAppRequest.text" :initial-owner="miniAppRequest.owner"
        @close="miniAppRequest = null" />
    </Teleport>

    <!-- 搜索栏行为设置弹窗 -->
    <easy-dialog
      v-model="showSettingsDialog"
      title="搜索与 AI 快捷栏设置"
      width="min(440px, 94vw)"
      height="min(280px, 80vh)"
    >
      <div class="settings-panel">
        <div class="setting-row">
          <div>
            <div class="setting-title">搜索后自动添加为快捷入口</div>
            <div class="setting-desc">默认关闭：仅当你手动点击「＋」时才把指令保存到下方图标栏</div>
          </div>
          <el-switch v-model="autoSaveSearchToShortcut" @change="persistSettings" />
        </div>
        <div class="setting-row">
          <div>
            <div class="setting-title">默认交互模式</div>
            <div class="setting-desc">打开页面时输入框默认使用问 AI 或网页搜索</div>
          </div>
          <el-select v-model="defaultMode" style="width: 120px" @change="persistSettings">
            <el-option
              v-for="engine in engines"
              :key="engine.id"
              :label="engine.label"
              :value="engine.id"
            />
          </el-select>
        </div>
      </div>
    </easy-dialog>
  </div>
</template>

<script lang="ts" src="./searchWidget.ts"></script>

<style lang="scss" scoped src="./searchWidget.scss"></style>
