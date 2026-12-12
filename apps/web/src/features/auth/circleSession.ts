// 限定圈子编辑器与动态互动，不影响全站登录和续期流程。请求重试沿用第一次取得的信号。
let writes = new AbortController();

/** 写请求开始前留住本次会话；异步压图和令牌续发后仍不能改用下一个账号发送。 */
export function circleWriteSignal(): AbortSignal {
  return writes.signal;
}

/** 只在圈子会话结束时作废原来的信号；同一账号的短令牌轮换不触发。 */
export function cancelCircleWrites() {
  const previous = writes;
  writes = new AbortController();
  previous.abort();
}
