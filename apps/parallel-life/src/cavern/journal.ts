import { passage } from "../storyText";
import { explore, topics, type Expedition, type Topic } from "./expedition";

export const cavernKey = (owner: string) => "parallel-life:tide-cavern:v1:" + encodeURIComponent(owner);

const object = (value: unknown): value is Record<string,unknown> =>
  typeof value === "object" && !!value && !Array.isArray(value);

/** 只接受可从入口逐步重走的行动序列；旧记录损坏时不猜测装备或重新请求向导。 */
export function decode(raw: string | null): Expedition | null {
  if (raw === null) return null;
  if (raw.length > 8192) throw new Error("bad_expedition");
  const data: unknown = JSON.parse(raw);
  if (!object(data) || data.version !== 1 || typeof data.id !== "string" || !/^[a-f0-9-]{36}$/.test(data.id) ||
    Object.keys(data).length !== (data.guide ? 5 : 4) ||
    (data.difficulty !== "coast" && data.difficulty !== "surge") || !Array.isArray(data.steps) ||
    data.steps.length > 12 || !data.steps.every(id => Number.isInteger(id) && id >= 0 && id <= 8)) {
    throw new Error("bad_expedition");
  }
  const run: Expedition = { id:data.id, version:1, difficulty:data.difficulty, steps:data.steps };
  explore(run);
  if (data.guide !== undefined) {
    const answer = data.guide;
    if (!object(answer) || typeof answer.at !== "number" || !Number.isInteger(answer.at) ||
      answer.at < 1 || answer.at > run.steps.length || !topics.includes(answer.topic as Topic) ||
      explore({ ...run, steps:run.steps.slice(0,answer.at) }).status !== "exploring") throw new Error("bad_guide");
    const topic = answer.topic as Topic;
    const at = answer.at;
    if (answer.state === "done" && Object.keys(answer).length === 4 && passage(answer.text)) {
      run.guide = { state:"done", topic, at, text:answer.text };
    } else if ((answer.state === "pending" || answer.state === "closed") && Object.keys(answer).length === 3) {
      run.guide = { state:answer.state, topic, at };
    } else throw new Error("bad_guide");
  }
  return run;
}

/** 读与写在同一账号的锁内。更新依赖旧快照，除向导回填以外均要求严格版本相等。 */
export function updateJournal(
  key: string, active: () => boolean, transform: (raw: string | null) => Expedition,
) {
  const write = () => {
    if (!active()) throw new Error("identity");
    const next = JSON.stringify(transform(localStorage.getItem(key)));
    const value = decode(next);
    if (!value) throw new Error("bad_write");
    localStorage.setItem(key,next);
    return { raw:next, value };
  };
  return navigator.locks ? navigator.locks.request(key,write) : Promise.resolve(write());
}
