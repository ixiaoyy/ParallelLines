import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
// 开发态的严格模式会重复挂载 Canvas；上游 R3F 的延迟清理可关掉刚重挂的 WebGL。
root.render(import.meta.env.DEV ? <App /> : (
  <React.StrictMode>
    <App />
  </React.StrictMode>
));
