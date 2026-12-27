import type { ExposeParam, ToolbarNames } from "md-editor-v3";
import { message } from "ant-design-vue";
import { uiText } from "@/shared/i18n/locale";

// 标题控件通过编辑器的第一个自定义槽挂载。只导入类型，普通读帖不提前加载编辑器。
export const postTools: ToolbarNames[] = [
  "bold", "italic", "quote", "unorderedList", "orderedList", "codeRow", "code",
  "link", "image", "table", "strikeThrough", "=", "revoke", "next", "preview", "fullscreen",
];
export const articleTools: ToolbarNames[] = [0, ...postTools];

/** 每轮从第一行开始顺序调用，标题与发帖检查都跳过代码围栏和资讯卡片。 */
export function articleLineFilter() {
  let fence = "";
  let card = false;
  return (text:string) => {
    if (card) {
      if (text.trim() === ":::") card = false;
      return false;
    }
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(text);
    if (fence) {
      if (marker?.[1].startsWith(fence) && !marker[2].trim()) fence = "";
      return false;
    }
    if (marker && (marker[1][0] === "~" || !marker[2].includes("`"))) {
      fence = marker[1];
      return false;
    }
    if (text.trim() === ":::news-card") {
      card = true;
      return false;
    }
    return true;
  };
}

/** 对光标行或选中的完整行切换标题。仅改行首，映射原选区，整次操作只产生一个撤销步骤。 */
export function toggleHeading(editor: ExposeParam | null, level: 2 | 3) {
  const view = editor?.getEditorView();
  if (!view || view.composing || view.state.readOnly) return;
  const { state } = view;
  const { doc, selection } = state;
  const rows = new Set<number>();
  for (const range of selection.ranges) {
    const first = doc.lineAt(range.from).number;
    // 选区恰好到下一行行首时，不给下一行意外加上标记。
    const last = doc.lineAt(range.empty ? range.to : range.to - 1).number;
    for (let n = first; n <= last; n++) rows.add(n);
  }

  // 只有主动按标题键时才检查选区之前的围栏。与圈子首帖的同类、等长或更长结束标记一致。
  const prefix = "#".repeat(level) + " ";
  const targets: { from: number; to: number; same: boolean }[] = [];
  const editable = articleLineFilter();
  const lastLine = doc.lineAt(selection.ranges[selection.ranges.length - 1].to).number;
  for (let number = 1; number <= lastLine; number++) {
    const { from, text } = doc.line(number);
    if (!editable(text)) continue;
    if (!rows.has(number) || (rows.size > 1 && !text.trim())) continue;
    // 仅识别带分隔空白的标题，保留正文话题、编号、代码和普通井号。
    const existing = /^( {0,3})(#{1,6})[ \t]+/.exec(text);
    const at = from + (existing?.[1].length ?? 0);
    targets.push({ from: at, to: from + (existing?.[0].length ?? 0), same: existing?.[2].length === level });
  }
  if (!targets.length) {
    message.info(uiText("请选择代码块和资讯卡片以外的正文行"));
    view.focus();
    return;
  }
  const remove = targets.every(item => item.same);
  const changes = state.changes(targets.map(({ from, to }) => ({ from, to, insert: remove ? "" : prefix })));
  view.dispatch({ changes, selection: selection.map(changes, 1), scrollIntoView: true, userEvent: "format.heading" });
  view.focus();
}

/** 仅接管首帖输入区原有的 Ctrl/Cmd+2、3，避免原生追加命令叠出多层井号。 */
export function headingShortcut(event: KeyboardEvent, editor: ExposeParam | null) {
  if (!editor || event.isComposing || event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey)) return;
  if (event.key !== "2" && event.key !== "3") return;
  if (!(event.target instanceof HTMLElement) || !event.target.closest(".cm-content")) return;
  event.preventDefault();
  event.stopPropagation();
  toggleHeading(editor, event.key === "2" ? 2 : 3);
}
