import { ref } from "vue";
import { usePractice } from "../usePractice";
import {
  advance, completed, debatePrompt, decodeDebate, finish, motions, opposite, pending, start,
  transcript, validText, type Debate, type Persona, type Side,
} from "./debate";

export function useDebate(owner: string, dismiss: () => void) {
  const practice = usePractice<Debate>(owner,dismiss,{
    kind:"debate", filename:"雾港辩论记录.txt", maxLength:320,
    decode:decodeDebate, prompt:debatePrompt, advance, completed, pending, finish, transcript,
  });
  const { run, choosing, waiting, busy, invalid, write, reset, mayDiscard } = practice;
  const motion = ref<string>(motions[0].text), side = ref<Side>("for"), persona = ref<Persona>("skeptic");

  function begin() {
    if (!choosing.value || !validText(motion.value.trim(),100) || busy.value || waiting.value) return;
    if (invalid.value && !window.confirm("请先核对本人钱包。确认用新一局替换损坏的记录？")) return;
    if (run.value && !window.confirm("确认替换上一局的发言和复盘？需要保留时请先下载。")) return;
    void write(start({ motion:motion.value.trim(),side:side.value,persona:persona.value }));
  }

  function setup(swap: boolean) {
    if (busy.value || !run.value || waiting.value) return;
    if (!mayDiscard()) return;
    reset();
    motion.value = run.value.motion;
    side.value = swap ? opposite(run.value.side) : run.value.side;
    persona.value = run.value.persona;
    choosing.value = true;
  }

  return { ...practice, motion, side, persona, begin, setup };
}
