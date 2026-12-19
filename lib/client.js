/**
 * 自动生成，请勿手改 —— 源码在 client/，用 `npm run build` 重新生成。
 * 改完记得把本文件一起提交：`dsh plugin add deck-craft-studio` 只安装、不构建。
 */
window.__ModuleLoader__.load({
  id: "deck-craft-studio",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
      "use strict";
      var __create = Object.create;
      var __defProp = Object.defineProperty;
      var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
      var __getOwnPropNames = Object.getOwnPropertyNames;
      var __getProtoOf = Object.getPrototypeOf;
      var __hasOwnProp = Object.prototype.hasOwnProperty;
      var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
      var __export = (target, all) => {
        for (var name2 in all)
          __defProp(target, name2, { get: all[name2], enumerable: true });
      };
      var __copyProps = (to, from, except, desc) => {
        if (from && typeof from === "object" || typeof from === "function") {
          for (let key of __getOwnPropNames(from))
            if (!__hasOwnProp.call(to, key) && key !== except)
              __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
        }
        return to;
      };
      var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
        // If the importer is in node compatibility mode or this is not an ESM
        // file that has been converted to a CommonJS file using a Babel-
        // compatible transform (i.e. "__esModule" has not been set), then set
        // "default" to the CommonJS "module.exports" for node compatibility.
        isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
        mod
      ));
      var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
      var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

      // client/index.tsx
      var index_exports = {};
      __export(index_exports, {
        apply: () => apply,
        inject: () => inject,
        name: () => name
      });
      module.exports = __toCommonJS(index_exports);
      var React15 = __toESM(require("react"), 1);

      // client/panel.tsx
      var React14 = __toESM(require("react"), 1);

      // client/api.ts
      var ConflictError = class extends Error {
        constructor(revision, message) {
          super(
            message || (revision === void 0 ? "revision 冲突：服务端没给出版本号" : `revision 冲突：服务端是 ${revision}`)
          );
          __publicField(this, "revision", revision);
          this.name = "ConflictError";
        }
      };
      var PREFIX = "/deck-craft-studio/api";
      var REQUEST_TIMEOUT_MS = 3e4;
      var EXPORT_TIMEOUT_MS = 18e4;
      function timeoutSignal(ms) {
        return typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(ms) : void 0;
      }
      function isTimeout(error) {
        const name2 = error?.name;
        return name2 === "TimeoutError" || name2 === "AbortError";
      }
      async function call(path, init, timeoutMs = REQUEST_TIMEOUT_MS) {
        let res;
        try {
          res = await fetch(`${PREFIX}${path}`, {
            signal: timeoutSignal(timeoutMs),
            ...init,
            headers: init?.body ? { "content-type": "application/json", ...init?.headers || {} } : init?.headers
          });
        } catch (error) {
          if (isTimeout(error)) {
            throw new Error(`宿主 ${Math.round(timeoutMs / 1e3)} 秒无响应，已停止等待；未保存的改动仍在本地，可重试或查看宿主日志`);
          }
          throw new Error(`网络不通：连不上宿主路由（${error.message}）`);
        }
        let payload = null;
        try {
          payload = await res.json();
        } catch {
          payload = null;
        }
        if (res.status === 409) {
          const info = payload?.conflict;
          const raw = info?.revision ?? payload?.revision;
          const revision = typeof raw === "number" && Number.isFinite(raw) ? raw : void 0;
          throw new ConflictError(revision, String(payload?.error ?? ""));
        }
        if (!res.ok || !payload || payload.ok === false) {
          throw new Error(String(payload && payload.error || `请求失败（HTTP ${res.status}）`));
        }
        return payload;
      }
      var q = (params) => Object.entries(params).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
      async function failExport(res) {
        if (res.status === 409) {
          const payload = await res.json().catch(() => null);
          const raw = payload?.conflict?.revision;
          const revision = typeof raw === "number" && Number.isFinite(raw) ? raw : void 0;
          throw new ConflictError(revision, payload?.error || "");
        }
        let message = `导出失败（HTTP ${res.status}）`;
        try {
          const payload = await res.json();
          if (payload?.error) message = payload.error;
          const blockers = payload?.detail?.blockers;
          if (Array.isArray(blockers) && blockers.length > 0) {
            message += "\n" + blockers.map((issue) => `第 ${issue.page ?? "?"} 页：${issue.description ?? "质检阻断"}${issue.suggestion ? `（${issue.suggestion}）` : ""}`).join("\n");
          }
        } catch {
        }
        throw new Error(message);
      }
      var api = {
        state: (sessionId) => call(`/state?${q({ sessionId })}`),
        tabOpened: (sessionId, key) => call(`/tab-opened`, { method: "POST", body: JSON.stringify({ sessionId, key }) }),
        setActive: (sessionId, key) => call(`/active`, { method: "POST", body: JSON.stringify({ sessionId, key }) }),
        /** 读取某工程攒下的意图（deck-intent 持久化；宿主原样存取，结构由客户端负责）。 */
        intents: (sessionId, key) => call(`/intents?${q({ sessionId, key })}`),
        /** 覆盖保存某工程的意图列表；空数组即清除该工程的存档。 */
        saveIntents: (sessionId, key, intents) => call(`/intents`, {
          method: "POST",
          body: JSON.stringify({ sessionId, key, intents })
        }),
        project: (sessionId, key) => call(`/project?${q({ sessionId, key })}`),
        page: (sessionId, key, page) => call(`/page?${q({ sessionId, key, page })}`),
        edit: (sessionId, key, baseRevision, ops) => call(`/edit`, {
          method: "POST",
          body: JSON.stringify({ sessionId, key, baseRevision, ops })
        }),
        undo: (sessionId, key, baseRevision, steps = 1) => call(`/undo`, {
          method: "POST",
          body: JSON.stringify({ sessionId, key, baseRevision, steps })
        }),
        redo: (sessionId, key, baseRevision, steps = 1) => call(`/redo`, {
          method: "POST",
          body: JSON.stringify({ sessionId, key, baseRevision, steps })
        }),
        uploadMedia: (sessionId, key, payload) => call(`/media/upload`, {
          method: "POST",
          body: JSON.stringify({ sessionId, key, ...payload })
        }),
        mediaUrl: (sessionId, key, src) => `${PREFIX}/media?${q({ sessionId, key, src })}`,
        /** 面板质检：与 ppt_check 同一条规则层，返回全量 issues 供常驻反馈区展示。 */
        check: (sessionId, key) => call(`/check`, {
          method: "POST",
          body: JSON.stringify({ sessionId, key })
        }, EXPORT_TIMEOUT_MS),
        /** 面板动效审计：只读解析 PPTD 源（不渲染、不改工程），结果常驻到用户关闭。 */
        motionAudit: (sessionId, key) => call(`/motion-audit`, {
          method: "POST",
          body: JSON.stringify({ sessionId, key })
        }),
        /**
         * 面板导出口径：宿主把 pptx 落到工程目录 `export/` 下，只回相对路径与字节数——
         * 桌面外壳的下载没有可回读的落点，落盘 + 可见路径才是「点了就有反应」的确定性结果。
         */
        async exportPptxToProject(sessionId, key) {
          let res;
          try {
            res = await fetch(`${PREFIX}/export`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ sessionId, key, save: true }),
              signal: timeoutSignal(EXPORT_TIMEOUT_MS)
            });
          } catch (error) {
            if (isTimeout(error)) throw new Error(`导出 ${EXPORT_TIMEOUT_MS / 1e3} 秒未完成，已停止等待；可查看宿主日志后重试`);
            throw new Error(`网络不通：连不上宿主路由（${error.message}）`);
          }
          if (!res.ok) await failExport(res);
          const payload = await res.json().catch(() => ({}));
          return {
            relativePath: String(payload?.relativePath || ""),
            absolutePath: String(payload?.absolutePath || ""),
            filename: String(payload?.filename || "deck.pptx"),
            revision: Number(payload?.revision || 0),
            bytes: Number(payload?.bytes || 0)
          };
        },
        /**
         * 导出产物的主机侧「打开方式」：枚举系统关联应用（与 DSH「已编辑」文件菜单同一套
         * dsh-native-command 原语）。canOpen=false 或查询失败时 applications 为空数组——
         * 菜单降级为只剩「显示文件位置」。
         */
        async exportOpenMenu(sessionId, key, file) {
          const params = `sessionId=${encodeURIComponent(sessionId)}&key=${encodeURIComponent(key)}&file=${encodeURIComponent(file)}`;
          const payload = await call(`/export/open-menu?${params}`);
          return { canOpen: Boolean(payload?.canOpen), applications: Array.isArray(payload?.applications) ? payload.applications : [] };
        },
        /** 打开导出文件：默认关联应用 / 指定 application(id) / action:'reveal' 显示文件位置。 */
        async exportOpen(sessionId, key, file, opts) {
          await call(`/export/open`, {
            method: "POST",
            body: JSON.stringify({ sessionId, key, file, application: opts?.application, action: opts?.action })
          });
        },
        /** 版本历史列表：游标位置 + 全部快照元数据（升序）。 */
        async listHistory(sessionId, key) {
          const params = `sessionId=${encodeURIComponent(sessionId)}&key=${encodeURIComponent(key)}`;
          return call(`/history?${params}`);
        },
        /** 读一份历史快照（已按 PPTD 解析，面板画布直渲预览用；只读，不动工程）。 */
        async getHistoryPages(sessionId, key, revision) {
          const params = `sessionId=${encodeURIComponent(sessionId)}&key=${encodeURIComponent(key)}&revision=${revision}`;
          return call(`/history/pages?${params}`);
        },
        /** 恢复到指定历史版本；baseRevision 过期 → 409 ConflictError。 */
        async restoreHistory(sessionId, key, revision, baseRevision) {
          return call(`/history/restore`, {
            method: "POST",
            body: JSON.stringify({ sessionId, key, revision, baseRevision })
          });
        }
      };

      // client/icons.tsx
      var React = __toESM(require("react"), 1);
      var import_jsx_runtime = require("react/jsx-runtime");
      function PptMark({ size = 16, className, style }) {
        const uid = React.useId().replace(/:/g, "");
        const slide = `deckcraft-slide-${uid}`;
        const motion = `deckcraft-motion-${uid}`;
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: size, height: size, viewBox: "0 0 36 36", fill: "none", "aria-hidden": "true", className, style, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("defs", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("linearGradient", { id: slide, x1: "7", y1: "9", x2: "28", y2: "24", gradientUnits: "userSpaceOnUse", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", { stopColor: "#15B8A6" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", { offset: "1", stopColor: "#0B6B78" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("linearGradient", { id: motion, x1: "11", y1: "26", x2: "26", y2: "15", gradientUnits: "userSpaceOnUse", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", { stopColor: "#FFB15C" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", { offset: "1", stopColor: "#FF6B4A" })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "6.5", y: "8.5", width: "23", height: "16", rx: "3", fill: `url(#${slide})` }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M10.5 19.5C13.5 19.5 14.5 12.5 18 12.5C21.5 12.5 21.5 18.5 25.5 18.5", stroke: "#FFFFFF", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "10.5", cy: "19.5", r: "1.6", fill: "#FFFFFF" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M23.2 14.3L25.7 18.3L21.7 19.1", stroke: `url(#${motion})`, strokeWidth: "1.9", strokeLinecap: "round", strokeLinejoin: "round" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "10", y: "9.7", width: "7.5", height: "1.6", rx: "0.8", fill: "#FFFFFF", fillOpacity: "0.9" })
        ] });
      }
      function GlyphSvg({ size = 15, className, style, children }) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "svg",
          {
            width: size,
            height: size,
            viewBox: "0 0 16 16",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: 1.35,
            strokeLinecap: "round",
            strokeLinejoin: "round",
            "aria-hidden": "true",
            className,
            style,
            children
          }
        );
      }
      function UndoGlyph(props) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(GlyphSvg, { ...props, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M6.2 4.2 3.4 7l2.8 2.8" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3.4 7h6.4a3.6 3.6 0 1 1 0 7.2H8.2" })
        ] });
      }
      function RedoGlyph(props) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(GlyphSvg, { ...props, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9.8 4.2 12.6 7 9.8 9.8" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12.6 7H6.2a3.6 3.6 0 1 0 0 7.2h1.6" })
        ] });
      }
      function ExportGlyph(props) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(GlyphSvg, { ...props, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 2.6v7" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5.2 7 8 9.8 10.8 7" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3 11.4v1.4a1.2 1.2 0 0 0 1.2 1.2h7.6a1.2 1.2 0 0 0 1.2-1.2v-1.4" })
        ] });
      }
      function ImportGlyph(props) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(GlyphSvg, { ...props, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9.2 2.8H4.6a1.4 1.4 0 0 0-1.4 1.4v7.6a1.4 1.4 0 0 0 1.4 1.4h6.8a1.4 1.4 0 0 0 1.4-1.4V6.2Z" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9.2 2.8v3.4h3.6" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7 8.2v3.2M5.4 9.8h3.2" })
        ] });
      }
      function NewPageGlyph(props) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(GlyphSvg, { ...props, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4.6 2.8h6.8a1.8 1.8 0 0 1 1.8 1.8v6.8a1.8 1.8 0 0 1-1.8 1.8H4.6a1.8 1.8 0 0 1-1.8-1.8V4.6a1.8 1.8 0 0 1 1.8-1.8Z" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 5.6v4.8M5.6 8h4.8" })
        ] });
      }
      function HistoryGlyph(props) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(GlyphSvg, { ...props, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3.2 8a4.8 4.8 0 1 0 1.5-3.5" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3 2.8v2.7h2.7" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 5.3V8l2 1.4" })
        ] });
      }
      function CheckGlyph(props) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(GlyphSvg, { ...props, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M13.2 8A5.2 5.2 0 1 1 8 2.8 5.2 5.2 0 0 1 13.2 8Z" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5.7 8.1 7.4 9.8l3-3.4" })
        ] });
      }
      function MotionGlyph(props) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(GlyphSvg, { ...props, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M2.6 12.2c2.9 0 3.3-6 6.3-6 1.6 0 2.3 1.6 3.2 2.6" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M11 6.6l2.4 2.2-2.6 1.9" })
        ] });
      }
      function DuplicateGlyph(props) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(GlyphSvg, { ...props, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5.6 5.6h6.8a1 1 0 0 1 1 1v6.8a1 1 0 0 1-1 1H5.6a1 1 0 0 1-1-1V6.6a1 1 0 0 1 1-1Z" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3.4 10.4V4.2a1 1 0 0 1 1-1h6.2" })
        ] });
      }
      function TrashGlyph(props) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(GlyphSvg, { ...props, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3.4 4.6h9.2" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M6.2 4.6V3.5a.9.9 0 0 1 .9-.9h1.8a.9.9 0 0 1 .9.9v1.1" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4.8 4.6l.6 8a1 1 0 0 0 1 .9h3.2a1 1 0 0 0 1-.9l.6-8" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M6.9 7.2v3.8M9.1 7.2v3.8" })
        ] });
      }
      function CloseGlyph(props) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GlyphSvg, { ...props, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6" }) });
      }
      function ChevronLeftGlyph(props) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GlyphSvg, { ...props, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9.8 3.8 5.6 8l4.2 4.2" }) });
      }
      function ChevronRightGlyph(props) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GlyphSvg, { ...props, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M6.2 3.8 10.4 8l-4.2 4.2" }) });
      }
      function PulseGlyph(props) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GlyphSvg, { ...props, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M2.4 8.2h2.8l1.4-3.4 2 6.6 1.6-3.2h3.4" }) });
      }
      function FolderGlyph(props) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GlyphSvg, { ...props, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M2.6 4.7a1.1 1.1 0 0 1 1.1-1.1h2.4l1.4 1.6h4.8a1.1 1.1 0 0 1 1.1 1.1v5.1a1.1 1.1 0 0 1-1.1 1.1H3.7a1.1 1.1 0 0 1-1.1-1.1Z" }) });
      }

      // client/components/ProjectList.tsx
      var React2 = __toESM(require("react"), 1);
      var import_jsx_runtime2 = require("react/jsx-runtime");
      var START_PROMPT = "请用 DeckCraft Studio 做一份演示：先确认受众与目标，再设计视觉系统和连续场景，创建 PPTD 工程，渲染、质检并导出可编辑 PPTX。";
      function ProjectList({ store }) {
        const state = React2.useSyncExternalStore(store.subscribe, store.getSnapshot);
        const copyPrompt = async () => {
          try {
            await navigator.clipboard.writeText(START_PROMPT);
            store.actions.toast("提示词已复制，粘贴到对话即可开始", "info");
          } catch {
            store.actions.toast("复制失败：请直接输入「用 DeckCraft 做一份演示」", "error", { lingerMs: 3e4 });
          }
        };
        if (!state.projects.length) {
          return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "ppt-blank", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "ppt-blank-card", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "ppt-brand", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(PptMark, { size: 24 }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "DeckCraft" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "ppt-blank-title", children: "还没有演示文稿工程" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("p", { className: "ppt-blank-desc", children: [
              "在对话里说「用 DeckCraft 做一份演示」；已有 PPTX 让模型先 ",
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: "ppt_import" }),
              "，已有工程用",
              " ",
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: "ppt_open" }),
              "。"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "ppt-actions-row", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "ppt-btn ppt-btn-primary", onClick: () => void copyPrompt(), children: "复制开始提示词" }) })
          ] }) });
        }
        return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "ppt-blank", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "ppt-blank-card", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "ppt-brand", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(PptMark, { size: 24 }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "DeckCraft" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("p", { className: "ppt-blank-desc", children: [
            "点一份继续编辑；或者让模型 ",
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: "ppt_open" }),
            "。"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "ppt-projlist", role: "list", children: state.projects.map((proj) => {
            const active = proj.key === state.activeKey;
            return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
              "button",
              {
                type: "button",
                className: "ppt-projrow",
                "data-active": active ? "true" : "false",
                onClick: () => void store.actions.openProject(proj.key),
                "aria-pressed": active,
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "ppt-projrow-title", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(PptMark, { size: 14 }),
                    proj.dir
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "ppt-projrow-meta", children: [
                    "key ",
                    proj.key
                  ] })
                ]
              },
              proj.key
            );
          }) }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("p", { className: "ppt-blank-desc", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(ImportGlyph, { size: 13, style: { verticalAlign: -2 } }),
            " 导入 .pptx → 走模型工具（ppt_import / ppt_open）"
          ] })
        ] }) });
      }

      // client/components/ThumbStrip.tsx
      var React5 = __toESM(require("react"), 1);

      // client/components/PptdView.tsx
      var React4 = __toESM(require("react"), 1);

      // client/render/media.ts
      function canvasMediaUrl(ref, resolve) {
        if (typeof ref !== "string") return "";
        const relative = ref.replaceAll("\\", "/");
        const parts = relative.split("/");
        if (parts.length < 2 || parts[0] !== "media" || relative.includes(":") || parts.some((p) => !p || p === "." || p === "..")) return "";
        return resolve ? resolve(relative) : parts.map(encodeURIComponent).join("/");
      }

      // client/render/sanitize.ts
      var ALLOWED_TAGS = /* @__PURE__ */ new Set([
        "p",
        "ul",
        "ol",
        "li",
        "br",
        "span",
        "strong",
        "em",
        "u",
        "s",
        "sup",
        "sub",
        "b",
        "i",
        "a"
      ]);
      var DROP_WITH_CONTENT = /* @__PURE__ */ new Set([
        "script",
        "style",
        "template",
        "noscript",
        "iframe",
        "object",
        "embed",
        "svg",
        "math",
        "title",
        "textarea",
        "select",
        "head"
      ]);
      var SAFE_HREF = /^(https?:\/\/|mailto:)/i;
      function linkAttrs(href) {
        const value = (href ?? "").trim();
        if (!SAFE_HREF.test(value)) return "";
        return ` href="${escapeAttr(value)}" target="_blank" rel="noopener noreferrer"`;
      }
      var ALLOWED_CSS = /* @__PURE__ */ new Set([
        "text-align",
        "line-height",
        "margin-top",
        "margin-left",
        "margin-right",
        "color",
        "background-color",
        "font-size",
        "font-family",
        "font-weight",
        "font-style",
        "text-decoration"
      ]);
      var CSS_VALUE_DENY = /(url\s*\(|expression\s*\(|javascript:|vbscript:|@import|<|>)/i;
      function sanitizeStyle(style) {
        const out = [];
        for (const decl of style.split(";")) {
          const idx = decl.indexOf(":");
          if (idx < 0) continue;
          const prop = decl.slice(0, idx).trim().toLowerCase();
          const value = decl.slice(idx + 1).trim();
          if (!ALLOWED_CSS.has(prop)) continue;
          if (!value || CSS_VALUE_DENY.test(value)) continue;
          if (prop === "text-align" && value.toLowerCase() === "distributed") {
            out.push("text-align:justify", "text-align-last:justify");
            continue;
          }
          out.push(`${prop}:${value}`);
        }
        return out.join(";");
      }
      function sanitizeHtml(html) {
        if (typeof DOMParser === "undefined") return sanitizeHtmlString(html);
        const doc = new DOMParser().parseFromString(html, "text/html");
        if (!doc.body) return "";
        return cleanChildren(doc.body);
      }
      function cleanChildren(node) {
        let out = "";
        for (const child of Array.from(node.childNodes)) {
          if (child.nodeType === 3) {
            out += escapeHtml(child.textContent ?? "");
          } else if (child.nodeType === 1) {
            out += cleanElement(child);
          }
        }
        return out;
      }
      function cleanElement(el) {
        const tag = el.tagName.toLowerCase();
        if (DROP_WITH_CONTENT.has(tag)) return "";
        if (!ALLOWED_TAGS.has(tag)) {
          return cleanChildren(el);
        }
        if (tag === "br") return "<br>";
        let style = "";
        const raw = el.getAttribute("style");
        if (raw) {
          const cleaned = sanitizeStyle(raw);
          if (cleaned) style = ` style="${escapeAttr(cleaned)}"`;
        }
        const link = tag === "a" ? linkAttrs(el.getAttribute("href")) : "";
        return `<${tag}${link}${style}>${cleanChildren(el)}</${tag}>`;
      }
      function sanitizeHtmlString(html) {
        let out = String(html);
        out = out.replace(/<(script|style|iframe|object|embed|form|link|meta)[\s\S]*?<\/\1>/gi, "");
        out = out.replace(/<(script|style|iframe|object|embed|form|link|meta)[^>]*\/?>/gi, "");
        out = out.replace(/\son\w+\s*=\s*"[^"]*"/gi, "");
        out = out.replace(/\son\w+\s*=\s*'[^']*'/gi, "");
        out = out.replace(/\son\w+\s*=\s*[^\s>]+/gi, "");
        out = out.replace(/(href|src)\s*=\s*(["']?)\s*(javascript|vbscript):[^"'>]*\2/gi, "");
        out = out.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)((?:\s+(?:"[^"]*"|'[^']*'|[^'">])*)?)\s*\/?>/g, (m, tag) => {
          const t = tag.toLowerCase();
          if (!ALLOWED_TAGS.has(t)) return "";
          if (t === "br") return "<br>";
          return m.startsWith("</") ? `</${t}>` : cleanOpenTag(m, t);
        });
        return out;
      }
      function cleanOpenTag(tagText, tag) {
        const styleMatch = tagText.match(/\sstyle\s*=\s*"([^"]*)"/i) || tagText.match(/\sstyle\s*=\s*'([^']*)'/i);
        const cleaned = styleMatch ? sanitizeStyle(styleMatch[1]) : "";
        const hrefMatch = tag === "a" ? tagText.match(/\shref\s*=\s*"([^"]*)"/i) || tagText.match(/\shref\s*=\s*'([^']*)'/i) : null;
        const link = hrefMatch ? linkAttrs(hrefMatch[1].replace(/&amp;/g, "&")) : "";
        return cleaned ? `<${tag}${link} style="${escapeAttr(cleaned)}">` : `<${tag}${link}>`;
      }
      function escapeHtml(s) {
        return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      }
      function escapeAttr(s) {
        return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      }

      // client/render/resolve.ts
      function resolveColor(value, theme) {
        if (typeof value !== "string" || !value) return void 0;
        if (value.startsWith("$")) {
          const key = value.slice(1);
          const hit = theme?.colors?.[key];
          return typeof hit === "string" ? hit : void 0;
        }
        return value;
      }
      var COLOR_PICKER_FALLBACK = "#1f2937";
      function normalizeHex(value) {
        if (typeof value !== "string") return null;
        const m = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(value.trim());
        if (!m) return null;
        let h = m[1].toLowerCase();
        if (h.length === 3) h = h.split("").map((c) => c + c).join("");
        return `#${h}`;
      }
      function colorFieldModel(value, theme) {
        const raw = typeof value === "string" ? value.trim() : "";
        if (!raw) return { ref: null, swatch: null, picker: COLOR_PICKER_FALLBACK };
        if (raw.startsWith("$")) {
          const resolved = theme?.colors?.[raw.slice(1)];
          const hex2 = normalizeHex(resolved);
          return { ref: raw, swatch: hex2, picker: hex2 ?? COLOR_PICKER_FALLBACK };
        }
        const hex = normalizeHex(raw);
        return { ref: null, swatch: hex, picker: hex ?? COLOR_PICKER_FALLBACK };
      }
      function deckTheme(deck) {
        const theme = deck?.theme;
        return theme && typeof theme === "object" ? theme : null;
      }
      function resolveTextStyle(content, theme) {
        const out = {};
        const ref = content.style;
        if (typeof ref === "string" && ref.startsWith("$")) {
          const base = theme?.textStyles?.[ref.slice(1)];
          if (base && typeof base === "object") Object.assign(out, base);
        }
        for (const [k, v] of Object.entries(content)) {
          if (k === "style" || k === "text" || k === "align" || k === "wrap") continue;
          out[k] = v;
        }
        if (typeof out.color === "string") out.color = resolveColor(out.color, theme) ?? out.color;
        if (typeof out.backgroundColor === "string")
          out.backgroundColor = resolveColor(out.backgroundColor, theme) ?? out.backgroundColor;
        return out;
      }
      function fillToCss(fill, theme, resolveMedia) {
        if (!fill || typeof fill !== "object") return void 0;
        const f = fill;
        const type = f.type;
        if (type === "solid") {
          return resolveColor(f.color, theme);
        }
        if (type === "gradient") {
          const stops = Array.isArray(f.stops) ? f.stops : [];
          const parts = stops.map((s) => {
            const st = s;
            const c = resolveColor(st.color, theme);
            if (!c) return null;
            const pos = typeof st.position === "number" ? st.position : typeof st.offset === "number" ? st.offset : 0;
            return `${c} ${Math.round(pos * 100)}%`;
          }).filter((x) => Boolean(x));
          if (!parts.length) return void 0;
          if (f.gradientType === "radial") return `radial-gradient(circle, ${parts.join(", ")})`;
          const pptdAngle = typeof f.angle === "number" ? f.angle : 0;
          return `linear-gradient(${pptdAngle + 90}deg, ${parts.join(", ")})`;
        }
        if (type === "pattern") {
          const fg = resolveColor(f.foreground, theme);
          const bg = resolveColor(f.background, theme);
          if (!fg || !bg) return fg ?? bg;
          return patternToCss(typeof f.preset === "string" ? f.preset : "pct50", fg, bg);
        }
        if (type === "image") {
          const src = canvasMediaUrl(f.src, resolveMedia);
          if (!src) return void 0;
          return `url("${escapeAttr(src)}") center/cover no-repeat`;
        }
        return void 0;
      }
      function borderToCss(border, theme) {
        if (!border || typeof border !== "object") return void 0;
        const b = border;
        const color = resolveColor(b.color, theme);
        if (!color) return void 0;
        const width = typeof b.width === "number" ? b.width : 1;
        const style = typeof b.style === "string" ? b.style : "solid";
        return `${width}px ${style} ${color}`;
      }
      function backgroundToCss(background, theme, resolveMedia) {
        if (typeof background === "string") return resolveColor(background, theme);
        if (background && typeof background === "object") {
          const b = background;
          if (typeof b.color === "string" && !b.type) return resolveColor(b.color, theme);
          return fillToCss(b, theme, resolveMedia);
        }
        return void 0;
      }
      function patternToCss(preset, fg, bg) {
        const heavy = /^dk|^wd/.test(preset);
        const light = /^lt|^nar|^dash/.test(preset);
        const line = heavy ? 3 : light ? 1 : 2;
        const step = /^nar/.test(preset) ? 4 : /^wd/.test(preset) ? 10 : 8;
        const stripes = (angle) => `repeating-linear-gradient(${angle}deg, ${fg} 0 ${line}px, transparent ${line}px ${step}px)`;
        const base = /Horz$|^horz$/.test(preset) ? [stripes(0)] : /Vert$|^vert$/.test(preset) ? [stripes(90)] : /UpDiag$|^upDiag$/.test(preset) ? [stripes(45)] : /DnDiag$|^dnDiag$/.test(preset) ? [stripes(-45)] : preset === "cross" || /Grid$/.test(preset) ? [stripes(0), stripes(90)] : preset === "diagCross" ? [stripes(45), stripes(-45)] : null;
        if (base) return `${base.join(", ")}, ${bg}`;
        const pct = /^pct(\d+)$/.exec(preset);
        const ink = pct ? Number(pct[1]) / 100 : 0.25;
        return blendCss(fg, bg, ink);
      }
      function blendCss(fg, bg, t) {
        const rgb = (hex) => {
          const m = /^#([0-9a-f]{6})/i.exec(hex);
          return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null;
        };
        const a = rgb(fg);
        const b = rgb(bg);
        if (!a || !b) return bg;
        const mix = a.map((v, i) => Math.round(v * t + b[i] * (1 - t)));
        return `#${mix.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
      }
      function shadowToCss(shadow, theme) {
        if (!shadow || typeof shadow !== "object") return void 0;
        const s = shadow;
        const color = resolveColor(s.color, theme) ?? "#00000080";
        const blur = typeof s.blur === "number" ? s.blur : 0;
        const offset = Array.isArray(s.offset) ? s.offset : [0, 0];
        const ox = typeof offset[0] === "number" ? offset[0] : 0;
        const oy = typeof offset[1] === "number" ? offset[1] : 0;
        return `${ox}px ${oy}px ${blur}px ${color}`;
      }

      // client/render/points.ts
      function pathFromPoints(pts, curve) {
        const [x0, y0] = pts[0];
        if (curve === "sharp" || pts.length === 2) {
          return `M${x0},${y0} ` + pts.slice(1).map(([x, y]) => `L${x},${y}`).join(" ");
        }
        let d = `M${x0},${y0}`;
        let i = 1;
        while (i < pts.length - 1) {
          const c1 = pts[i];
          if (i + 1 === pts.length - 1) {
            const end2 = pts[i + 1];
            d += ` Q${c1[0]},${c1[1]} ${end2[0]},${end2[1]}`;
            break;
          }
          const c2 = pts[i + 1];
          const end = pts[i + 2];
          d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${end[0]},${end[1]}`;
          i += 2;
        }
        return d;
      }

      // client/render/canvas-fit.ts
      function gcd(a, b) {
        let p = Math.abs(Math.round(a));
        let q2 = Math.abs(Math.round(b));
        while (q2) [p, q2] = [q2, p % q2];
        return p || 1;
      }
      function fitCanvas(cw, ch, w, h, dpr) {
        if (!(cw > 0) || !(w > 0) || !(h > 0)) return null;
        const ratio = dpr > 0 ? dpr : 1;
        const raw = Math.min(cw / w, ch > 0 ? ch / h : cw / w);
        const unit = gcd(w, h) * ratio;
        const steps = Math.floor(raw * unit + 1e-6);
        const scale = steps > 0 ? steps / unit : raw;
        const snap = (v) => Math.round(v * ratio) / ratio;
        return { scale, x: snap((cw - w * scale) / 2), y: snap((ch - h * scale) / 2) };
      }

      // client/render/table-rows.ts
      function normTableRows(rows) {
        if (!Array.isArray(rows)) return [];
        return rows.map(
          (r) => Array.isArray(r) ? r.map((c) => c && typeof c === "object" ? c : { text: c ?? "" }) : []
        );
      }
      function equalRatios(n) {
        return n > 0 ? Array.from({ length: n }, () => 1 / n) : [];
      }

      // client/render/table-model.ts
      function ratioList(value, count) {
        const nums = Array.isArray(value) ? value.filter((n) => typeof n === "number" && Number.isFinite(n) && n > 0) : [];
        if (nums.length === count && count > 0) {
          const sum = nums.reduce((a, b) => a + b, 0);
          return nums.map((n) => n / sum);
        }
        return Array.from({ length: Math.max(count, 1) }, () => 1 / Math.max(count, 1));
      }
      function tableStyleOf(content, theme) {
        const style = content.style;
        if (style && typeof style === "object" && !Array.isArray(style)) return style;
        if (typeof style === "string" && style.startsWith("$")) {
          const hit = theme?.tableStyles?.[style.slice(1)];
          if (hit && typeof hit === "object") return hit;
        }
        return {};
      }
      function tableCategoryStyleOf(style, r, c, lastRow, lastCol) {
        const bodyStyles = Array.isArray(style.bodyStyles) ? style.bodyStyles : [];
        const rowStyle = r === 0 ? style.firstRowStyle : r === lastRow ? style.lastRowStyle : bodyStyles.length ? bodyStyles[(r - 1) % bodyStyles.length] : void 0;
        const colStyle = c === 0 ? style.firstColumnStyle : c === lastCol ? style.lastColumnStyle : void 0;
        const row = rowStyle && typeof rowStyle === "object" ? rowStyle : {};
        const col = colStyle && typeof colStyle === "object" ? colStyle : {};
        return style.rowOverColumn === false ? { ...row, ...col } : { ...col, ...row };
      }
      var DEFAULT_CELL_BORDER = "1px solid #000000";
      function sideCss(side, theme) {
        if (side === null) return "none";
        if (side && typeof side === "object") return borderToCss(side, theme) ?? DEFAULT_CELL_BORDER;
        return DEFAULT_CELL_BORDER;
      }
      function cellBorderStyle(border, theme) {
        let sides;
        if (Array.isArray(border) && border.length === 2) sides = [border[0], border[1], border[0], border[1]];
        else if (Array.isArray(border) && border.length === 4) sides = [border[0], border[1], border[2], border[3]];
        else sides = [border, border, border, border];
        const [top, right, bottom, left] = sides.map((side) => sideCss(side, theme));
        return { borderTop: top, borderRight: right, borderBottom: bottom, borderLeft: left };
      }
      function tableCellViewModel(cell, base, theme) {
        const merged = { ...base, ...cell };
        const textStyle = resolveTextStyle({ ...merged, style: cell.textStyle }, theme);
        const align = Array.isArray(merged.align) ? merged.align : ["center", "middle"];
        const fontFamily = typeof textStyle.fontFamily === "string" ? textStyle.fontFamily : void 0;
        const fontSize = typeof textStyle.fontSize === "number" ? textStyle.fontSize : 14;
        return {
          html: sanitizeHtml(String(cell.text ?? "")),
          background: fillToCss(merged.fill, theme),
          color: resolveColor(textStyle.color, theme) ?? "#1f2937",
          fontFamily: fontFamily ? `'${fontFamily}', sans-serif` : void 0,
          fontSize,
          fontWeight: textStyle.bold ? 700 : 400,
          fontStyle: textStyle.italic ? "italic" : "normal",
          lineHeight: typeof textStyle.lineHeight === "number" ? textStyle.lineHeight : 1.25,
          textAlign: align[0] === "center" ? "center" : align[0] === "right" ? "right" : "left",
          justifyContent: align[0] === "center" ? "center" : align[0] === "right" ? "flex-end" : "flex-start",
          alignItems: align[1] === "top" ? "flex-start" : align[1] === "bottom" ? "flex-end" : "center",
          ...cellBorderStyle(merged.border, theme)
        };
      }
      function tableModelOf(content) {
        const rows = normTableRows(content.rows);
        const widestRow = Math.max(
          0,
          ...rows.map((row) => row.reduce((sum, cell) => sum + Math.max(1, Number(cell.colSpan) || 1), 0))
        );
        const columns = Array.isArray(content.columnWidths) && content.columnWidths.length > 0 ? content.columnWidths.length : widestRow;
        const occupied = rows.map(() => new Array(columns).fill(false));
        const cells = [];
        rows.forEach((row, r) => {
          let c = 0;
          for (const cell of row) {
            while (c < columns && occupied[r][c]) c += 1;
            if (c >= columns) break;
            const rowSpan = Math.max(1, Math.min(Number(cell.rowSpan) || 1, rows.length - r));
            const colSpan = Math.max(1, Math.min(Number(cell.colSpan) || 1, columns - c));
            for (let dr = 0; dr < rowSpan; dr++) for (let dc = 0; dc < colSpan; dc++) occupied[r + dr][c + dc] = true;
            cells.push({ r, c, rowSpan, colSpan, cell });
            c += colSpan;
          }
        });
        return {
          rows,
          cells,
          columns,
          columnWidths: ratioList(content.columnWidths, columns),
          rowHeights: ratioList(content.rowHeights, rows.length)
        };
      }

      // client/components/TableView.tsx
      var import_jsx_runtime3 = require("react/jsx-runtime");
      function TableView({ content, theme }) {
        const model = tableModelOf(content);
        if (!model.rows.length || !model.columns) {
          return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { fontSize: 12, color: "#6b7280", padding: 8 }, children: "空表格" });
        }
        const tableStyle = tableStyleOf(content, theme);
        const baseStyle = tableStyle.cellStyle && typeof tableStyle.cellStyle === "object" ? tableStyle.cellStyle : {};
        return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
          "div",
          {
            className: "pptd-table-grid",
            style: {
              display: "grid",
              gridTemplateColumns: model.columnWidths.map((r) => `${r}fr`).join(" "),
              gridTemplateRows: model.rowHeights.map((r) => `${r}fr`).join(" "),
              width: "100%",
              height: "100%",
              overflow: "hidden",
              borderCollapse: "collapse"
            },
            children: model.cells.map(({ r, c, rowSpan, colSpan, cell }) => {
              const category = tableCategoryStyleOf(tableStyle, r, c, model.rows.length - 1, model.columns - 1);
              const { html, ...style } = tableCellViewModel(cell, { ...baseStyle, ...category }, theme);
              return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "div",
                {
                  className: "pptd-table-cell",
                  style: {
                    ...style,
                    gridRow: `${r + 1} / span ${rowSpan}`,
                    gridColumn: `${c + 1} / span ${colSpan}`,
                    boxSizing: "border-box",
                    minWidth: 0,
                    minHeight: 0,
                    overflow: "hidden",
                    padding: "0 8px",
                    display: "flex"
                  },
                  dangerouslySetInnerHTML: { __html: html }
                },
                `${r}:${c}`
              );
            })
          }
        );
      }

      // client/components/ChartView.tsx
      var React3 = __toESM(require("react"), 1);

      // client/render/chart-model.ts
      var CHART_PALETTE = ["#2456c4", "#c8102e", "#f2b705", "#2e7d5b", "#7a4ca3", "#d56a2d"];
      function patternOf(fill, theme) {
        if (!fill || typeof fill !== "object") return void 0;
        const rec = fill;
        if (rec.type !== "pattern" || typeof rec.preset !== "string") return void 0;
        const foreground = resolveColor(rec.foreground, theme);
        const background = resolveColor(rec.background, theme);
        if (!foreground || !background) return void 0;
        return { preset: rec.preset, foreground, background };
      }
      function paintOf(fill, index, theme) {
        const first = Array.isArray(fill) ? fill[0] : fill;
        const pattern = patternOf(first, theme);
        if (pattern) return { color: pattern.foreground, pattern };
        if (typeof first === "string") {
          return { color: resolveColor(first, theme) ?? CHART_PALETTE[index % CHART_PALETTE.length] };
        }
        if (first && typeof first === "object") {
          const rec = first;
          const solid = resolveColor(rec.color, theme);
          if (solid) return { color: solid };
          const stops = Array.isArray(rec.stops) ? rec.stops : [];
          const stop = stops[0];
          const gradient = resolveColor(stop?.color, theme);
          if (gradient) return { color: gradient };
        }
        return { color: CHART_PALETTE[index % CHART_PALETTE.length] };
      }
      function columnIndex(cols, name2, fallback) {
        if (typeof name2 === "number" && Number.isInteger(name2)) return name2;
        if (typeof name2 === "string") {
          const index = cols.findIndex((col) => String(col) === name2);
          if (index >= 0) return index;
        }
        return fallback;
      }
      function labelPointOf(value, theme) {
        if (!value || typeof value !== "object") return null;
        const rec = value;
        const offset = rec.offset && typeof rec.offset === "object" ? rec.offset : {};
        const out = { show: rec.show !== false };
        if (typeof offset.x === "number" && typeof offset.y === "number") out.offset = { x: offset.x, y: offset.y };
        if (typeof rec.fontSize === "number") out.fontSize = rec.fontSize;
        if (rec.bold === true) out.bold = true;
        const color = resolveColor(rec.color, theme);
        if (color) out.color = color;
        return out;
      }
      function dataLabelModelOf(chartValue, seriesValue, theme) {
        const chart = chartValue && typeof chartValue === "object" ? chartValue : {};
        const series = seriesValue && typeof seriesValue === "object" ? seriesValue : {};
        if (!Object.keys(chart).length && !Object.keys(series).length) return void 0;
        const merged = { ...chart, ...series };
        const rawPoints = Array.isArray(merged.points) ? merged.points : void 0;
        return {
          show: merged.show === true,
          ...typeof merged.fontSize === "number" ? { fontSize: merged.fontSize } : {},
          ...typeof merged.fontFamily === "string" ? { fontFamily: merged.fontFamily } : {},
          ...typeof merged.numberFormat === "string" ? { numberFormat: merged.numberFormat } : {},
          ...resolveColor(merged.color, theme) ? { color: resolveColor(merged.color, theme) } : {},
          ...rawPoints ? { points: rawPoints.map((point) => labelPointOf(point, theme)) } : {}
        };
      }
      function chartModelOf(content, theme) {
        const data = content.data && typeof content.data === "object" ? content.data : {};
        const cols = Array.isArray(data.cols) ? data.cols : [];
        const rows = Array.isArray(data.rows) ? data.rows.filter(Array.isArray) : [];
        const specs = Array.isArray(content.series) ? content.series : [];
        const first = specs.find((raw) => raw && typeof raw === "object");
        const yAxis = content.yAxis && typeof content.yAxis === "object" ? content.yAxis : {};
        const horizontal = first?.type === "bar" && yAxis.type === "category";
        return specs.flatMap((raw, seriesIndex) => {
          if (!raw || typeof raw !== "object") return [];
          const spec = raw;
          const encode = spec.encode && typeof spec.encode === "object" ? spec.encode : {};
          const categoryIndex = columnIndex(cols, horizontal ? encode.y : encode.x, horizontal ? 1 : 0);
          const valueIndex = columnIndex(cols, horizontal ? encode.x : encode.y, horizontal ? 0 : 1);
          const categories = rows.map((row) => String(row[categoryIndex] ?? ""));
          const fills = Array.isArray(spec.fill) ? spec.fill : void 0;
          const paint = paintOf(spec.fill, seriesIndex, theme);
          const points = rows.flatMap((row, rowIndex) => {
            const rawValue = row[valueIndex];
            if (rawValue === null || rawValue === void 0 || typeof rawValue === "string" && rawValue.trim() === "") return [];
            const value = Number(rawValue);
            if (!Number.isFinite(value)) return [];
            const slice = fills && fills.length > 0 ? paintOf(fills[rowIndex % fills.length], rowIndex, theme) : void 0;
            return [{
              category: String(row[categoryIndex] ?? ""),
              value,
              ...slice ? { paint: slice } : {}
            }];
          });
          if (!points.length) return [];
          const dataLabels = dataLabelModelOf(content.dataLabels, spec.dataLabels, theme);
          const innerRadius = typeof spec.innerRadius === "number" && Number.isFinite(spec.innerRadius) ? Math.max(0, Math.min(0.9, spec.innerRadius)) : 0;
          return [{
            kind: typeof spec.type === "string" ? spec.type : "bar",
            name: typeof spec.name === "string" ? spec.name : `系列 ${seriesIndex + 1}`,
            color: paint.color,
            ...paint.pattern ? { pattern: paint.pattern } : {},
            categories,
            points,
            ...typeof spec.stack === "string" ? { stack: spec.stack } : {},
            ...innerRadius > 0 ? { innerRadius } : {},
            ...typeof spec.startAngle === "number" ? { startAngle: spec.startAngle } : {},
            ...dataLabels ? { dataLabels } : {}
          }];
        });
      }
      function round10(value) {
        return Number(value.toFixed(10));
      }
      function niceScale(values, minOverride, maxOverride, adaptive = false) {
        let min = minOverride ?? (adaptive ? Math.min(...values) : Math.min(0, ...values));
        let max = maxOverride ?? (adaptive ? Math.max(...values) : Math.max(0, ...values));
        if (!Number.isFinite(min)) min = 0;
        if (!Number.isFinite(max)) max = min + 1;
        if (adaptive && max <= min) {
          const pad = Math.abs(min) * 0.1 || 1;
          if (minOverride === void 0) min -= pad;
          if (maxOverride === void 0) max += pad;
          if (max <= min) max = min + 1;
        }
        const span = adaptive ? Math.max(Number.EPSILON, max - min) : Math.max(1, max - min);
        const rough = span / 4;
        const power = 10 ** Math.floor(Math.log10(rough));
        const ratio = rough / power;
        const step = (ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 5 ? 5 : 10) * power;
        const low = minOverride ?? round10(Math.floor(min / step) * step);
        const high = maxOverride ?? round10(Math.ceil(max / step) * step);
        const ticks = [];
        for (let value = low; value <= high + step * 1e-3; value += step) ticks.push(round10(value));
        return { min: low, max: high, ticks };
      }
      function numberOf(raw) {
        if (raw === null || raw === void 0 || typeof raw === "string" && raw.trim() === "") return void 0;
        const value = Number(raw);
        return Number.isFinite(value) ? value : void 0;
      }

      // client/render/chart-xy-model.ts
      function recOf(value) {
        return value && typeof value === "object" && !Array.isArray(value) ? value : {};
      }
      function chartKindOf(content) {
        const specs = Array.isArray(content.series) ? content.series : [];
        const types = /* @__PURE__ */ new Set();
        for (const raw of specs) {
          if (raw && typeof raw === "object") types.add(typeof raw.type === "string" ? raw.type : "bar");
        }
        const special = ["scatter", "bubble", "radar", "candlestick"].filter((type) => types.has(type));
        if (!special.length) return "classic";
        return types.size === 1 ? special[0] : "mixed";
      }
      function lineOf(value, theme, fallbackColor) {
        if (!value || typeof value !== "object" || Array.isArray(value)) return void 0;
        const rec = value;
        const stops = recOf(rec.gradient).stops;
        const color = resolveColor(rec.color, theme) ?? resolveColor(recOf(Array.isArray(stops) ? stops[0] : void 0).color, theme) ?? fallbackColor;
        return {
          ...color ? { color } : {},
          ...typeof rec.width === "number" && rec.width > 0 ? { width: rec.width } : {},
          ...rec.style === "dash" ? { dash: "4 3" } : rec.style === "dot" ? { dash: "1.5 2.5" } : {}
        };
      }
      function textWidthOf(text, fontSize) {
        let width = 0;
        for (const ch of text) width += (ch.codePointAt(0) ?? 0) > 255 ? fontSize : fontSize * 0.56;
        return width;
      }
      var LEGEND_ROW = 18;
      var LEGEND_GAP = 14;
      var LEGEND_SWATCH = 14;
      function chartFrameOf(content, size, items, insets, theme) {
        const { width, height } = size;
        let { left, right, top, bottom } = insets;
        const titleRaw = content.title;
        const titleCfg = recOf(titleRaw);
        const titleText = typeof titleRaw === "string" ? titleRaw : typeof titleCfg.text === "string" ? titleCfg.text : "";
        let title;
        if (titleText) {
          const fontSize = typeof titleCfg.fontSize === "number" ? titleCfg.fontSize : 14;
          const color = resolveColor(titleCfg.color, theme);
          title = {
            text: titleText,
            x: width / 2,
            y: 6 + fontSize,
            fontSize,
            ...color ? { color } : {},
            ...typeof titleCfg.fontFamily === "string" ? { fontFamily: titleCfg.fontFamily } : {}
          };
          top += fontSize + 12;
        }
        const legendRaw = content.legend;
        const legendCfg = recOf(legendRaw);
        const showLegend = legendRaw !== false && legendCfg.show !== false && items.length > 0;
        let legend;
        if (showLegend) {
          const position = ["top", "bottom", "left", "right"].find((p) => p === legendCfg.position) ?? "bottom";
          const fontSize = typeof legendCfg.fontSize === "number" ? legendCfg.fontSize : 10;
          const widths = items.map((item) => LEGEND_SWATCH + textWidthOf(item.name, fontSize));
          const place = (name2, color2, x, y) => ({
            name: name2,
            color: color2,
            swatchX: x,
            swatchY: y + 4,
            textX: x + LEGEND_SWATCH,
            textY: y + 4 + fontSize * 0.85
          });
          const placed = [];
          if (position === "top" || position === "bottom") {
            const maxRow = Math.max(40, width - 16);
            const rows = [[]];
            let used = 0;
            widths.forEach((w, index) => {
              const row = rows[rows.length - 1];
              if (row.length && used + LEGEND_GAP + w > maxRow) {
                rows.push([index]);
                used = w;
              } else {
                used += (row.length ? LEGEND_GAP : 0) + w;
                row.push(index);
              }
            });
            const blockH = rows.length * LEGEND_ROW + 6;
            const y0 = position === "bottom" ? height - blockH + 3 : top + 2;
            rows.forEach((row, rowIndex) => {
              const total = row.reduce((sum, index) => sum + widths[index], 0) + LEGEND_GAP * (row.length - 1);
              let x = (width - total) / 2;
              for (const index of row) {
                placed.push(place(items[index].name, items[index].color, x, y0 + rowIndex * LEGEND_ROW));
                x += widths[index] + LEGEND_GAP;
              }
            });
            if (position === "bottom") bottom += blockH;
            else top += blockH;
          } else {
            const colW = Math.max(...widths) + 8;
            const blockH = items.length * LEGEND_ROW;
            const x0 = position === "left" ? 8 : width - colW - 4;
            const y0 = top + Math.max(0, (height - top - bottom - blockH) / 2);
            items.forEach((item, index) => placed.push(place(item.name, item.color, x0, y0 + index * LEGEND_ROW)));
            if (position === "left") left += colW + 8;
            else right += colW + 8;
          }
          const color = resolveColor(legendCfg.color, theme);
          legend = {
            position,
            fontSize,
            ...color ? { color } : {},
            ...typeof legendCfg.fontFamily === "string" ? { fontFamily: legendCfg.fontFamily } : {},
            items: placed
          };
        }
        return {
          ...title ? { title } : {},
          ...legend ? { legend } : {},
          plot: {
            left,
            top,
            width: Math.max(10, width - left - right),
            height: Math.max(10, height - top - bottom)
          }
        };
      }
      function tableOf(content) {
        const data = recOf(content.data);
        return {
          cols: Array.isArray(data.cols) ? data.cols : [],
          rows: Array.isArray(data.rows) ? data.rows.filter(Array.isArray) : []
        };
      }
      function withDefaults(content, spec) {
        const type = typeof spec.type === "string" ? spec.type : "";
        const defaults = recOf(recOf(content.seriesDefaults)[type]);
        const merged = { ...defaults, ...spec };
        for (const key of Object.keys(defaults)) {
          const base = defaults[key];
          const own = spec[key];
          if (base && own && typeof base === "object" && typeof own === "object" && !Array.isArray(base) && !Array.isArray(own)) {
            merged[key] = { ...base, ...own };
          }
        }
        return merged;
      }
      function filteredRows(table, spec) {
        const filter = recOf(spec.dataFilter);
        if (typeof filter.col !== "string" || filter.value === void 0) return table.rows;
        const index = table.cols.findIndex((col) => String(col) === filter.col);
        if (index < 0) return table.rows;
        return table.rows.filter((row) => String(row[index]) === String(filter.value));
      }
      function axisOf(value) {
        return Array.isArray(value) ? recOf(value[0]) : recOf(value);
      }
      function markerGeometry(shape, cx, cy, size) {
        const h = size / 2;
        const fmt = (pairs) => pairs.map(([x, y]) => `${x},${y}`).join(" ");
        if (shape === "rect") return { type: "polygon", points: fmt([[cx - h, cy - h], [cx + h, cy - h], [cx + h, cy + h], [cx - h, cy + h]]) };
        if (shape === "diamond") return { type: "polygon", points: fmt([[cx, cy - h], [cx + h, cy], [cx, cy + h], [cx - h, cy]]) };
        if (shape === "triangle") return { type: "polygon", points: fmt([[cx, cy - h], [cx + h, cy + h], [cx - h, cy + h]]) };
        return { type: "circle", cx, cy, r: h };
      }
      function bubbleRadius(size, maxSize, scale, range) {
        const s = Math.max(0, size);
        const m = Math.max(0, maxSize);
        if (m <= 0) return range[0];
        const t = scale === "linear" ? s / m : scale === "log" ? Math.log1p(s) / Math.log1p(m) : Math.sqrt(s / m);
        return range[0] + (range[1] - range[0]) * Math.min(1, t);
      }
      function sizeRangeOf(value) {
        if (!Array.isArray(value) || value.length < 2) return void 0;
        const a = numberOf(value[0]);
        const b = numberOf(value[1]);
        if (a === void 0 || b === void 0 || a < 0 || b < 0) return void 0;
        return [Math.min(a, b), Math.max(a, b)];
      }
      function axisModelOf(axis, scale, position, theme) {
        const show = axis.show !== false;
        const label = recOf(axis.label);
        const color = resolveColor(label.color, theme);
        const gridStyle = lineOf(axis.gridLine, theme);
        const axisStyle = lineOf(axis.axisLine, theme);
        return {
          show,
          gridLine: show && axis.gridLine !== false,
          label: show && axis.label !== false,
          axisLine: show && axis.axisLine !== false,
          ...gridStyle ? { gridStyle } : {},
          ...axisStyle ? { axisStyle } : {},
          ...typeof label.fontSize === "number" ? { fontSize: label.fontSize } : {},
          ...color ? { color } : {},
          ...typeof label.fontFamily === "string" ? { fontFamily: label.fontFamily } : {},
          ...typeof label.numberFormat === "string" ? { numberFormat: label.numberFormat } : {},
          min: scale.min,
          max: scale.max,
          reverse: axis.reverse === true,
          ticks: scale.ticks.map((value) => ({ value, pos: position(value) }))
        };
      }
      function xyModelOf(content, theme, size, kind) {
        if (chartKindOf(content) !== kind) return null;
        const table = tableOf(content);
        const specs = Array.isArray(content.series) ? content.series : [];
        const raws = [];
        specs.forEach((rawSpec, seriesIndex) => {
          if (!rawSpec || typeof rawSpec !== "object") return;
          const spec = withDefaults(content, rawSpec);
          if (spec.type !== kind) return;
          const encode = recOf(spec.encode);
          const xi = columnIndex(table.cols, encode.x, 0);
          const yi = columnIndex(table.cols, encode.y, 1);
          const si = columnIndex(table.cols, encode.size, 2);
          const rows = filteredRows(table, spec).flatMap((row) => {
            const x = numberOf(row[xi]);
            const y = numberOf(row[yi]);
            if (x === void 0 || y === void 0) return [];
            if (kind === "bubble") {
              const s = numberOf(row[si]);
              if (s === void 0) return [];
              return [{ x, y, size: Math.max(0, s) }];
            }
            return [{ x, y }];
          });
          if (!rows.length) return;
          const marker = recOf(spec.marker);
          const paint = paintOf(kind === "scatter" && marker.fill !== void 0 ? marker.fill : spec.fill, seriesIndex, theme);
          raws.push({
            spec,
            seriesIndex,
            name: typeof spec.name === "string" ? spec.name : String(table.cols[yi] ?? `系列 ${seriesIndex + 1}`),
            color: paint.color,
            rows
          });
        });
        if (!raws.length) return null;
        const frame = chartFrameOf(
          content,
          size,
          raws.map((raw) => ({ name: raw.name, color: raw.color })),
          { left: 44, right: 14, top: 14, bottom: 30 },
          theme
        );
        const { plot } = frame;
        const short = Math.min(plot.width, plot.height);
        const maxSize = Math.max(0, ...raws.flatMap((raw) => raw.rows.map((row) => row.size ?? 0)));
        const defaultRange = [0, Math.max(8, Math.round(short * 0.12))];
        const ranges = raws.map((raw) => sizeRangeOf(raw.spec.sizeRange) ?? defaultRange);
        const markerMax = Math.max(0, ...raws.map((raw) => {
          const s = recOf(raw.spec.marker).size;
          return typeof s === "number" && s > 0 ? s : Math.max(6, Math.min(12, Math.round(short * 0.03)));
        }));
        const rMax = kind === "bubble" ? Math.max(0, ...ranges.map((range) => range[1])) : markerMax / 2 + 1;
        const xAxisRaw = axisOf(content.xAxis);
        const yAxisRaw = axisOf(content.yAxis);
        const scaleOf = (values, axis, plotPx) => {
          const min = numberOf(axis.min);
          const max = numberOf(axis.max);
          let padded = values;
          if (rMax > 0 && values.length) {
            const lo = Math.min(...values);
            const hi = Math.max(...values);
            const pad = (hi - lo) * rMax / Math.max(1, plotPx - 2 * rMax);
            if (pad > 0) padded = [lo - pad, hi + pad];
          }
          if (min === void 0 && max === void 0 && values.length > 1) {
            const u = [...new Set(values)].sort((a, b) => a - b);
            if (u.every((v, i) => Number.isInteger(v) && (i === 0 || v - u[i - 1] === 1))) {
              padded = [Math.min(padded[0], u[0] - 0.5), Math.max(padded[padded.length - 1], u[u.length - 1] + 0.5)];
            }
          }
          return niceScale(padded, min, max, true);
        };
        const xScale = scaleOf(raws.flatMap((raw) => raw.rows.map((row) => row.x)), xAxisRaw, plot.width);
        const yScale = scaleOf(raws.flatMap((raw) => raw.rows.map((row) => row.y)), yAxisRaw, plot.height);
        const xReverse = xAxisRaw.reverse === true;
        const yReverse = yAxisRaw.reverse === true;
        const frac = (value, scale, reverse) => {
          const span = scale.max - scale.min || 1;
          return reverse ? (scale.max - value) / span : (value - scale.min) / span;
        };
        const xPos = (value) => plot.left + frac(value, xScale, xReverse) * plot.width;
        const yPos = (value) => plot.top + plot.height - frac(value, yScale, yReverse) * plot.height;
        const defaultMarker = Math.max(6, Math.min(12, Math.round(short * 0.03)));
        const series = raws.map((raw, index) => {
          const { spec } = raw;
          const marker = recOf(spec.marker);
          const shape = ["circle", "rect", "diamond", "triangle"].find((s) => s === marker.shape) ?? "circle";
          const markerSize = typeof marker.size === "number" && marker.size > 0 ? marker.size : defaultMarker;
          const scale = ["linear", "sqrt", "log"].find((s) => s === spec.sizeScale) ?? "sqrt";
          const border = lineOf(kind === "scatter" && marker.border !== void 0 ? marker.border : spec.border, theme, "#000000");
          const dataLabels = dataLabelModelOf(content.dataLabels, spec.dataLabels, theme);
          return {
            kind,
            name: raw.name,
            color: raw.color,
            opacity: kind === "bubble" ? 0.7 : 1,
            ...kind === "scatter" ? { marker: { shape, size: markerSize } } : {},
            ...border ? { border } : {},
            labelPlacement: kind === "scatter" ? "above" : "center",
            points: raw.rows.map((row) => {
              const px = xPos(row.x);
              const py = yPos(row.y);
              const r = kind === "bubble" ? bubbleRadius(row.size ?? 0, maxSize, scale, ranges[index]) : void 0;
              return {
                x: row.x,
                y: row.y,
                px,
                py,
                ...kind === "bubble" ? { size: row.size ?? 0, r } : {},
                value: row.y,
                labelX: px,
                labelY: kind === "scatter" ? py - markerSize / 2 - 4 : py
              };
            }),
            ...dataLabels ? { dataLabels } : {}
          };
        });
        return {
          kind,
          width: size.width,
          height: size.height,
          plot,
          xAxis: axisModelOf(xAxisRaw, xScale, xPos, theme),
          yAxis: axisModelOf(yAxisRaw, yScale, yPos, theme),
          series,
          ...frame.title ? { title: frame.title } : {},
          ...frame.legend ? { legend: frame.legend } : {}
        };
      }
      function scatterModelOf(content, theme, size) {
        return xyModelOf(content, theme, size, "scatter");
      }
      function bubbleModelOf(content, theme, size) {
        return xyModelOf(content, theme, size, "bubble");
      }
      function nullHandlingOf(value) {
        return value === "zero" || value === "gap" || value === "connect" ? value : void 0;
      }
      function polyPath(points, closed) {
        const body = points.map(([x, y], index) => `${index ? "L" : "M"}${round2(x)},${round2(y)}`).join(" ");
        return closed ? `${body} Z` : body;
      }
      function round2(value) {
        return Math.round(value * 100) / 100;
      }
      function smoothPath(points, closed) {
        const n = points.length;
        if (n < 3) return polyPath(points, closed && n > 1);
        const at = (i) => closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))];
        let d = `M${round2(points[0][0])},${round2(points[0][1])}`;
        const segments = closed ? n : n - 1;
        for (let i = 0; i < segments; i += 1) {
          const p0 = at(i - 1);
          const p1 = at(i);
          const p2 = at(i + 1);
          const p3 = at(i + 2);
          const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
          const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
          d += ` C${round2(c1[0])},${round2(c1[1])} ${round2(c2[0])},${round2(c2[1])} ${round2(p2[0])},${round2(p2[1])}`;
        }
        return closed ? `${d} Z` : d;
      }
      function runsOf(points, handling) {
        const valid = points.filter((p) => p !== null);
        if (!valid.length) return [];
        if (handling !== "gap" || valid.length === points.length) return [{ pts: valid, closed: valid.length >= 3 }];
        const runs = [];
        let current = [];
        for (const point of points) {
          if (point) current.push(point);
          else if (current.length) {
            runs.push(current);
            current = [];
          }
        }
        if (current.length) runs.push(current);
        if (runs.length > 1 && points[0] && points[points.length - 1]) {
          const last = runs.pop();
          runs[0] = [...last, ...runs[0]];
        }
        return runs.map((pts) => ({ pts, closed: false }));
      }
      function radarModelOf(content, theme, size) {
        if (chartKindOf(content) !== "radar") return null;
        const table = tableOf(content);
        const specs = Array.isArray(content.series) ? content.series : [];
        const merged = [];
        specs.forEach((raw, seriesIndex) => {
          if (raw && typeof raw === "object") merged.push({ spec: withDefaults(content, raw), seriesIndex });
        });
        if (!merged.length || !table.rows.length) return null;
        const categoryIndex = columnIndex(table.cols, recOf(merged[0].spec.encode).category, 0);
        const labels = table.rows.map((row) => String(row[categoryIndex] ?? ""));
        const n = labels.length;
        const handling = merged.map(({ spec }) => nullHandlingOf(spec.nullHandling)).find((value) => value !== void 0) ?? "connect";
        const raws = merged.flatMap(({ spec, seriesIndex }) => {
          const yi = columnIndex(table.cols, recOf(spec.encode).y, 1);
          const values = table.rows.map((row) => {
            const value = numberOf(row[yi]);
            return value === void 0 ? handling === "zero" ? 0 : null : value;
          });
          if (values.every((value) => value === null)) return [];
          return [{
            spec,
            name: typeof spec.name === "string" ? spec.name : String(table.cols[yi] ?? `系列 ${seriesIndex + 1}`),
            color: paintOf(spec.lineColor, seriesIndex, theme).color,
            values
          }];
        });
        if (!raws.length) return null;
        const frame = chartFrameOf(
          content,
          size,
          raws.map((raw) => ({ name: raw.name, color: raw.color })),
          { left: 12, right: 12, top: 12, bottom: 12 },
          theme
        );
        const { plot } = frame;
        const cx = plot.left + plot.width / 2;
        const cy = plot.top + plot.height / 2;
        const labelW = Math.min(Math.max(...labels.map((text) => textWidthOf(text, 10))) + 8, plot.width * 0.3);
        const radius = Math.max(10, Math.min(plot.width / 2 - labelW, plot.height / 2 - 22));
        const spokeCfg = recOf(content.spokeAxis);
        const scale = niceScale(
          raws.flatMap((raw) => raw.values.filter((value) => value !== null)),
          numberOf(spokeCfg.min) ?? 0,
          numberOf(spokeCfg.max),
          true
        );
        const span = scale.max - scale.min || 1;
        const radiusOf = (value) => Math.max(0, Math.min(1, (value - scale.min) / span)) * radius;
        const direction = (index) => {
          const angle = 360 * index / n;
          const rad = angle * Math.PI / 180;
          return { angle, dx: Math.sin(rad), dy: -Math.cos(rad) };
        };
        const spokes = labels.map((label, index) => {
          const { angle, dx, dy } = direction(index);
          const labelR = radius + 10;
          return {
            index,
            label,
            angle,
            x: cx + dx * radius,
            y: cy + dy * radius,
            labelX: cx + dx * labelR,
            labelY: cy + dy * labelR + (dy > 0.2 ? 8 : dy < -0.2 ? -2 : 4),
            anchor: dx > 0.2 ? "start" : dx < -0.2 ? "end" : "middle"
          };
        });
        const rings = scale.ticks.filter((tick) => tick > scale.min + span * 1e-9).map((value) => {
          const r = radiusOf(value);
          return {
            value,
            radius: r,
            points: labels.map((_, index) => {
              const { dx, dy } = direction(index);
              return `${round2(cx + dx * r)},${round2(cy + dy * r)}`;
            }).join(" "),
            labelX: cx + 4,
            labelY: cy - r + 11
          };
        });
        const axisLabel = recOf(spokeCfg.label);
        const show = spokeCfg.show !== false;
        const axisColor = resolveColor(axisLabel.color, theme);
        const axisStyle = lineOf(spokeCfg.axisLine, theme);
        const gridStyle = lineOf(spokeCfg.gridLine, theme);
        const axis = {
          show,
          axisLine: show && spokeCfg.axisLine !== false,
          gridLine: show && spokeCfg.gridLine !== false,
          label: show && spokeCfg.label !== false,
          ...axisStyle ? { axisStyle } : {},
          ...gridStyle ? { gridStyle } : {},
          ...typeof axisLabel.fontSize === "number" ? { fontSize: axisLabel.fontSize } : {},
          ...axisColor ? { color: axisColor } : {},
          ...typeof axisLabel.fontFamily === "string" ? { fontFamily: axisLabel.fontFamily } : {},
          ...typeof axisLabel.numberFormat === "string" ? { numberFormat: axisLabel.numberFormat } : {}
        };
        const series = raws.map((raw) => {
          const { spec } = raw;
          const points = raw.values.map((value, index) => {
            if (value === null) return null;
            const { dx, dy } = direction(index);
            const r = radiusOf(value);
            return { x: cx + dx * r, y: cy + dy * r, value, labelX: cx + dx * (r + 9), labelY: cy + dy * (r + 9) };
          });
          const smooth = spec.smooth === true;
          const runs = runsOf(points, handling);
          const toPath = (pts, closed) => {
            const coords = pts.map((p) => [p.x, p.y]);
            return smooth ? smoothPath(coords, closed) : polyPath(coords, closed);
          };
          let area;
          if (spec.areaColor === false) area = false;
          else if (spec.areaColor === void 0 || spec.areaColor === null) area = { color: raw.color, opacity: 0.25 };
          else area = { color: paintOf(spec.areaColor, 0, theme).color, opacity: 1 };
          const markerRaw = spec.marker;
          let marker;
          if (markerRaw === true || markerRaw && typeof markerRaw === "object" && !Array.isArray(markerRaw)) {
            const cfg = recOf(markerRaw);
            const fillColor = cfg.fill !== void 0 ? paintOf(cfg.fill, 0, theme).color : raw.color;
            const border = lineOf(cfg.border, theme, "#000000");
            marker = {
              shape: ["circle", "rect", "diamond", "triangle"].find((s) => s === cfg.shape) ?? "circle",
              size: typeof cfg.size === "number" && cfg.size > 0 ? cfg.size : 6,
              color: fillColor,
              ...border ? { border } : {}
            };
          }
          const lineStyle = spec.lineStyle === "dash" ? "6 4" : spec.lineStyle === "dot" ? "2 3" : void 0;
          const dataLabels = dataLabelModelOf(content.dataLabels, spec.dataLabels, theme);
          return {
            name: raw.name,
            color: raw.color,
            width: typeof spec.width === "number" && spec.width > 0 ? spec.width : 2,
            ...lineStyle ? { dash: lineStyle } : {},
            smooth,
            nullHandling: handling,
            ...marker ? { marker } : {},
            area,
            points,
            outlines: runs.map((run) => toPath(run.pts, run.closed)),
            fills: area === false ? [] : runs.filter((run) => run.pts.length >= 3).map((run) => toPath(run.pts, true)),
            ...dataLabels ? { dataLabels } : {}
          };
        });
        return {
          width: size.width,
          height: size.height,
          plot,
          cx,
          cy,
          radius,
          spokes,
          rings,
          scale,
          axis,
          series,
          ...frame.title ? { title: frame.title } : {},
          ...frame.legend ? { legend: frame.legend } : {}
        };
      }
      function candlestickModelOf(content, theme, size) {
        if (chartKindOf(content) !== "candlestick") return null;
        const table = tableOf(content);
        const specs = Array.isArray(content.series) ? content.series : [];
        const raw = specs.find((s) => s && typeof s === "object");
        if (!raw) return null;
        const spec = withDefaults(content, raw);
        const encode = recOf(spec.encode);
        const xi = columnIndex(table.cols, encode.x, 0);
        const hi = columnIndex(table.cols, encode.high, 1);
        const li = columnIndex(table.cols, encode.low, 2);
        const ci = columnIndex(table.cols, encode.close, 3);
        const ohlc = encode.open !== void 0;
        const oi = ohlc ? columnIndex(table.cols, encode.open, 4) : -1;
        const rows = filteredRows(table, spec).flatMap((row) => {
          const high = numberOf(row[hi]);
          const low = numberOf(row[li]);
          const close = numberOf(row[ci]);
          const open = ohlc ? numberOf(row[oi]) : void 0;
          if (high === void 0 || low === void 0 || close === void 0 || ohlc && open === void 0) return [];
          return [{ label: String(row[xi] ?? ""), high, low, close, open }];
        });
        if (!rows.length) return null;
        const upFill = resolveColor(recOf(spec.upBars).fill, theme) ?? "#d93a2b";
        const downFill = resolveColor(recOf(spec.downBars).fill, theme) ?? "#2a9d5c";
        const lineColor = lineOf(spec.wickStyle, theme, "#555555")?.color ?? "#555555";
        const frame = chartFrameOf(content, size, [], { left: 44, right: 14, top: 14, bottom: 30 }, theme);
        const { plot } = frame;
        const axis = axisOf(content.yAxis);
        const scale = niceScale(rows.flatMap((r) => [r.high, r.low]), numberOf(axis.min), numberOf(axis.max), true);
        const span = scale.max - scale.min || 1;
        const yPos = (v) => plot.top + plot.height - (v - scale.min) / span * plot.height;
        const slot = plot.width / rows.length;
        const bodyW = slot * 0.5;
        const bars = rows.map((r, i) => {
          const cx = plot.left + slot * (i + 0.5);
          const up = ohlc ? r.close > r.open : true;
          const color = ohlc ? up ? upFill : downFill : resolveColor(recOf(spec.wickStyle).color, theme) ?? "#555555";
          const base = { label: r.label, cx, highY: yPos(r.high), lowY: yPos(r.low), closeY: yPos(r.close), up, color };
          if (!ohlc) return { ...base, dotR: 3 };
          const top = yPos(Math.max(r.open, r.close));
          const bottom = yPos(Math.min(r.open, r.close));
          return { ...base, openY: yPos(r.open), body: { x: cx - bodyW / 2, y: top, width: bodyW, height: Math.max(1, bottom - top) } };
        });
        const step = Math.max(1, Math.ceil(rows.length / Math.max(1, Math.floor(plot.width / 48))));
        return {
          width: size.width,
          height: size.height,
          plot,
          ohlc,
          xLabels: bars.filter((_, i) => i % step === 0).map((b) => ({ text: b.label, x: b.cx })),
          yAxis: { min: scale.min, max: scale.max, ticks: scale.ticks.map((value) => ({ value, pos: yPos(value) })) },
          bars,
          wick: lineOf(spec.wickStyle, theme, "#555555") ?? { color: "#555555" },
          ...lineOf(recOf(spec.upBars).border, theme) ? { upBorder: lineOf(recOf(spec.upBars).border, theme) } : {},
          ...lineOf(recOf(spec.downBars).border, theme) ? { downBorder: lineOf(recOf(spec.downBars).border, theme) } : {},
          ...frame.title ? { title: frame.title } : {},
          ...frame.legend ? { legend: frame.legend } : {}
        };
      }

      // client/render/pattern-svg.ts
      function strokeOf(preset) {
        const heavy = /^(dk|wd)/.test(preset);
        const light = /^(lt|nar|dash)/.test(preset);
        const width = heavy ? 3 : light ? 1 : 2;
        const step = /^(nar|lt|dk|dash)/.test(preset) ? 4 : /^wd/.test(preset) ? 8 : 8;
        return { width, step };
      }
      function patternTileOf(preset) {
        const { width, step } = strokeOf(preset);
        const tile = step * 2;
        const diag = (up) => {
          const lines = [];
          for (let offset = -tile; offset <= tile; offset += step) {
            lines.push(
              up ? { x1: offset, y1: tile, x2: offset + tile, y2: 0, width } : { x1: offset, y1: 0, x2: offset + tile, y2: tile, width }
            );
          }
          return lines;
        };
        const horiz = () => Array.from({ length: Math.floor(tile / step) }, (_v, i) => ({
          x1: 0,
          y1: i * step + step / 2,
          x2: tile,
          y2: i * step + step / 2,
          width
        }));
        const vert = () => Array.from({ length: Math.floor(tile / step) }, (_v, i) => ({
          x1: i * step + step / 2,
          y1: 0,
          x2: i * step + step / 2,
          y2: tile,
          width
        }));
        const dots = (radius, spacing) => {
          const out = [];
          for (let y = spacing / 2; y < tile; y += spacing) {
            for (let x = spacing / 2; x < tile; x += spacing) out.push({ cx: x, cy: y, r: radius });
          }
          return out;
        };
        if (/Horz$/.test(preset)) return { size: tile, lines: horiz(), dots: [] };
        if (/Vert$/.test(preset)) return { size: tile, lines: vert(), dots: [] };
        if (/UpDiag$/.test(preset)) return { size: tile, lines: diag(true), dots: [] };
        if (/DnDiag$/.test(preset)) return { size: tile, lines: diag(false), dots: [] };
        if (preset === "cross" || /Grid$/.test(preset)) {
          return { size: tile, lines: [...horiz(), ...vert()], dots: [] };
        }
        if (preset === "diagCross") return { size: tile, lines: [...diag(true), ...diag(false)], dots: [] };
        if (/^(smCheck|lgCheck)/.test(preset)) {
          return { size: tile, lines: [...diag(true), ...diag(false)], dots: [] };
        }
        const pct = /^pct(\d+)$/.exec(preset);
        if (pct) {
          const share = Number(pct[1]) / 100;
          const spacing = share >= 0.5 ? 4 : share >= 0.2 ? 7 : 10;
          return { size: tile, lines: [], dots: dots(Math.max(0.8, spacing * share * 0.5), spacing) };
        }
        return { size: tile, lines: [], dots: dots(2, 8) };
      }

      // client/components/ChartView.tsx
      var import_jsx_runtime4 = require("react/jsx-runtime");
      var GRID = "rgba(60,60,60,0.16)";
      var LABEL = "#5c5c5c";
      function usePatternDefs(paints) {
        return React3.useMemo(() => {
          const ids = /* @__PURE__ */ new Map();
          const defs = [];
          for (const paint of paints) {
            if (!paint) continue;
            const key = `${paint.preset}|${paint.foreground}|${paint.background}`;
            if (ids.has(key)) continue;
            const id = `pptd-pat-${ids.size}`;
            ids.set(key, id);
            defs.push({ id, pattern: paint });
          }
          return { idOf: (paint) => ids.get(`${paint.preset}|${paint.foreground}|${paint.background}`), defs };
        }, [paints]);
      }
      function PatternDefs({ defs }) {
        if (!defs.length) return null;
        return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("defs", { children: defs.map(({ id, pattern }) => {
          const tile = patternTileOf(pattern.preset);
          return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("pattern", { id, width: tile.size, height: tile.size, patternUnits: "userSpaceOnUse", children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("rect", { width: tile.size, height: tile.size, fill: pattern.background }),
            tile.lines.map((line, index) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
              "line",
              {
                x1: line.x1,
                y1: line.y1,
                x2: line.x2,
                y2: line.y2,
                stroke: pattern.foreground,
                strokeWidth: line.width
              },
              index
            )),
            tile.dots.map((dot, index) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("circle", { cx: dot.cx, cy: dot.cy, r: dot.r, fill: pattern.foreground }, index))
          ] }, id);
        }) });
      }
      function tickText(value) {
        return Math.abs(value) >= 1e3 ? value.toLocaleString("zh-CN") : String(value);
      }
      function recordOf(value) {
        return value && typeof value === "object" && !Array.isArray(value) ? value : {};
      }
      function axisTextStyle(axis, defaultSize) {
        const label = recordOf(axis.label);
        return {
          fontSize: typeof label.fontSize === "number" ? label.fontSize : defaultSize,
          fill: typeof label.color === "string" ? label.color : LABEL,
          ...typeof label.fontFamily === "string" ? { fontFamily: label.fontFamily } : {}
        };
      }
      function CartesianChart({
        model,
        content,
        width,
        height,
        fillOf,
        defs
      }) {
        const categories = Array.from(new Set(model.flatMap((series) => series.categories)));
        const horizontal = model[0]?.kind === "bar" && recordOf(content.yAxis).type === "category";
        const categoryAxis = recordOf(horizontal ? content.yAxis : content.xAxis);
        const valueAxis = recordOf(horizontal ? content.xAxis : content.yAxis);
        const bars = model.flatMap((series, seriesIndex) => series.kind === "bar" ? [{
          series,
          key: series.stack ? `stack:${series.stack}` : `series:${seriesIndex}`
        }] : []);
        const slotKeys = Array.from(new Set(bars.map((bar) => bar.key)));
        const stackKeys = Array.from(new Set(bars.filter((bar) => bar.series.stack).map((bar) => bar.key)));
        const scaleValues = model.flatMap((series) => series.points.map((point) => point.value));
        for (const category of categories) {
          for (const key of stackKeys) {
            let positive = 0;
            let negative = 0;
            for (const bar of bars.filter((item) => item.key === key)) {
              const value = bar.series.points.find((point) => point.category === category)?.value;
              if (value === void 0) continue;
              if (value >= 0) positive += value;
              else negative += value;
            }
            scaleValues.push(positive, negative);
          }
        }
        const minOverride = typeof valueAxis.min === "number" && Number.isFinite(valueAxis.min) ? valueAxis.min : void 0;
        const maxOverride = typeof valueAxis.max === "number" && Number.isFinite(valueAxis.max) ? valueAxis.max : void 0;
        const scale = niceScale(scaleValues, minOverride, maxOverride);
        const left = horizontal ? 76 : 38;
        const right = 12;
        const top = 14;
        const bottom = 30;
        const plotW = Math.max(10, width - left - right);
        const plotH = Math.max(10, height - top - bottom);
        const valueSpan = Math.max(1, scale.max - scale.min);
        const valuePosition = (value) => horizontal ? left + (value - scale.min) / valueSpan * plotW : top + plotH - (value - scale.min) / valueSpan * plotH;
        const zero = valuePosition(Math.max(scale.min, Math.min(0, scale.max)));
        const labelEvery = Math.max(1, Math.ceil(categories.length / 8));
        const valueGrid = valueAxis.show !== false && valueAxis.gridLine !== false;
        const valueLabels = valueAxis.show !== false && valueAxis.label !== false;
        const categoryLabels = categoryAxis.show !== false && categoryAxis.label !== false;
        const categoryAxisLine = categoryAxis.show !== false && categoryAxis.axisLine !== false;
        const valueLabelStyle = axisTextStyle(valueAxis, 9);
        const categoryLabelStyle = axisTextStyle(categoryAxis, 10);
        const requestedBarWidth = Number(content.barWidth);
        const barWidth = Number.isFinite(requestedBarWidth) && requestedBarWidth > 0 && requestedBarWidth <= 1 ? requestedBarWidth : 0.62;
        return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("svg", { width, height, viewBox: `0 0 ${width} ${height}`, style: { display: "block" }, children: [
          defs,
          scale.ticks.map((tick) => {
            if (!valueGrid && !valueLabels) return null;
            const pos = valuePosition(tick);
            return horizontal ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("g", { children: [
              valueGrid && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("line", { x1: pos, y1: top, x2: pos, y2: top + plotH, stroke: GRID, strokeWidth: 1 }),
              valueLabels && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("text", { x: pos, y: height - 10, textAnchor: "middle", ...valueLabelStyle, children: tickText(tick) })
            ] }, tick) : /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("g", { children: [
              valueGrid && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("line", { x1: left, y1: pos, x2: left + plotW, y2: pos, stroke: GRID, strokeWidth: 1 }),
              valueLabels && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("text", { x: left - 5, y: pos + 3, textAnchor: "end", ...valueLabelStyle, children: tickText(tick) })
            ] }, tick);
          }),
          categoryAxisLine && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
            "line",
            {
              x1: horizontal ? zero : left,
              y1: horizontal ? top : zero,
              x2: horizontal ? zero : left + plotW,
              y2: horizontal ? top + plotH : zero,
              stroke: "rgba(0,0,0,0.45)"
            }
          ),
          categories.map((category, categoryIndex) => {
            const slot = (horizontal ? plotH : plotW) / Math.max(1, categories.length);
            const center = (horizontal ? top : left) + slot * (categoryIndex + 0.5);
            const groupSize = slot * barWidth;
            const offsets = {};
            return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("g", { children: [
              model.map((series, seriesIndex) => {
                const point = series.points.find((item) => item.category === category);
                if (!point) return null;
                if (series.kind === "bar") {
                  const bar = bars.find((item) => item.series === series);
                  const barIndex = slotKeys.indexOf(bar.key);
                  const thickness = groupSize / Math.max(1, slotKeys.length);
                  const start = center - groupSize / 2 + barIndex * thickness + 1;
                  const band = Math.max(1, thickness - 2);
                  const offset = offsets[bar.key] ?? { positive: 0, negative: 0 };
                  const base = series.stack ? point.value >= 0 ? offset.positive : offset.negative : 0;
                  const end = base + point.value;
                  if (series.stack) {
                    if (point.value >= 0) offset.positive = end;
                    else offset.negative = end;
                    offsets[bar.key] = offset;
                  }
                  const valuePos = valuePosition(end);
                  const basePos = valuePosition(base);
                  const labels = series.dataLabels;
                  const dataLabel = labels?.show ? horizontal ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
                    "text",
                    {
                      x: series.stack ? (basePos + valuePos) / 2 : valuePos + (point.value >= 0 ? 5 : -5),
                      y: start + band / 2 + (labels.fontSize ?? 10) / 3,
                      textAnchor: series.stack ? "middle" : point.value >= 0 ? "start" : "end",
                      fontSize: labels.fontSize ?? 10,
                      fill: labels.color ?? LABEL,
                      ...labels.fontFamily ? { fontFamily: labels.fontFamily } : {},
                      children: point.value
                    }
                  ) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
                    "text",
                    {
                      x: start + band / 2,
                      y: valuePos + (point.value >= 0 ? -5 : 12),
                      textAnchor: "middle",
                      fontSize: labels.fontSize ?? 10,
                      fill: labels.color ?? LABEL,
                      ...labels.fontFamily ? { fontFamily: labels.fontFamily } : {},
                      children: point.value
                    }
                  ) : null;
                  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("g", { children: [
                    horizontal ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
                      "rect",
                      {
                        x: Math.min(basePos, valuePos),
                        y: start,
                        width: Math.max(1, Math.abs(valuePos - basePos)),
                        height: band,
                        rx: 2,
                        fill: fillOf(series.pattern, series.color)
                      }
                    ) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
                      "rect",
                      {
                        x: start,
                        y: Math.min(basePos, valuePos),
                        width: band,
                        height: Math.max(1, Math.abs(valuePos - basePos)),
                        rx: 2,
                        fill: fillOf(series.pattern, series.color)
                      }
                    ),
                    dataLabel
                  ] }, `${series.name}:${seriesIndex}`);
                }
                return null;
              }),
              categoryLabels && categoryIndex % labelEvery === 0 && (horizontal ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("text", { x: left - 7, y: center + 3, textAnchor: "end", ...categoryLabelStyle, children: category }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("text", { x: center, y: height - 10, textAnchor: "middle", ...categoryLabelStyle, children: category }))
            ] }, `${category}:${categoryIndex}`);
          }),
          model.filter((series) => series.kind === "line" || series.kind === "area").map((series) => {
            const slot = (horizontal ? plotH : plotW) / Math.max(1, categories.length);
            const points = categories.map((category, index) => {
              const point = series.points.find((item) => item.category === category);
              if (!point) return null;
              const categoryPos = (horizontal ? top : left) + slot * (index + 0.5);
              const valuePos = valuePosition(point.value);
              return horizontal ? [valuePos, categoryPos] : [categoryPos, valuePos];
            });
            const valid = points.filter((point) => point !== null);
            if (!valid.length) return null;
            const path = valid.map((point, index) => `${index ? "L" : "M"}${point[0]},${point[1]}`).join(" ");
            return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("g", { children: [
              series.kind === "area" && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
                "path",
                {
                  d: `${path} L${valid[valid.length - 1][0]},${horizontal ? top + plotH : zero} L${valid[0][0]},${horizontal ? top : zero} Z`,
                  fill: series.color,
                  opacity: 0.25
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("path", { d: path, fill: "none", stroke: series.color, strokeWidth: 2.5, strokeLinejoin: "round", strokeLinecap: "round" }),
              valid.map((point, index) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("circle", { cx: point[0], cy: point[1], r: 3, fill: series.color }, index))
            ] }, series.name);
          })
        ] });
      }
      function formatLabel(value, format) {
        if (!format) return String(Math.round(value * 100) / 100);
        const decimals = /\.(0+)/.exec(format)?.[1].length ?? 0;
        if (format.includes("%")) return `${(value * 100).toFixed(decimals)}%`;
        if (format.includes("E+")) return value.toExponential(decimals).toUpperCase();
        return value.toFixed(decimals).replace(/\B(?=(\d{3})+(?!\d))/g, format.includes("#,##0") ? "," : "");
      }
      function PieChart({
        series,
        width,
        height,
        fillOf,
        defs
      }) {
        const total = series.points.reduce((sum, point) => sum + Math.max(0, point.value), 0) || 1;
        const cx = width / 2;
        const cy = Math.max(35, (height - 24) / 2);
        const radius = Math.max(12, Math.min(width / 3, height / 3));
        const hole = Math.max(0, Math.min(0.9, series.innerRadius ?? 0));
        let angle = -Math.PI / 2 + (series.startAngle ?? 0) * Math.PI / 180;
        const labels = series.dataLabels;
        return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("svg", { width, height, viewBox: `0 0 ${width} ${height}`, style: { display: "block" }, children: [
          defs,
          series.points.map((point, index) => {
            const next = angle + Math.max(0, point.value) / total * Math.PI * 2;
            const x1 = cx + radius * Math.cos(angle);
            const y1 = cy + radius * Math.sin(angle);
            const x2 = cx + radius * Math.cos(next);
            const y2 = cy + radius * Math.sin(next);
            const large = next - angle > Math.PI ? 1 : 0;
            const slice = `M${cx},${cy} L${x1},${y1} A${radius},${radius} 0 ${large} 1 ${x2},${y2} Z`;
            angle = next;
            const paletteColor = index === 0 ? series.color : CHART_PALETTE[index % CHART_PALETTE.length];
            const paint = point.paint;
            return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
              "path",
              {
                d: slice,
                fill: fillOf(paint?.pattern, paint?.color ?? paletteColor),
                stroke: "#fff",
                strokeWidth: 1.5
              },
              `${point.category}:${index}`
            );
          }),
          hole > 0 && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("circle", { cx, cy, r: radius * hole, fill: "#fff" }),
          labels?.show && series.points.map((point, index) => {
            const override = labels.points?.[index] ?? null;
            if (override && override.show === false) return null;
            const offset = override?.offset;
            const x = cx + (offset ? offset.x * width : 0);
            const y = cy + (offset ? offset.y * height : 0) + (override?.fontSize ?? labels.fontSize ?? 10) / 3;
            return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
              "text",
              {
                x,
                y,
                textAnchor: "middle",
                fontSize: override?.fontSize ?? labels.fontSize ?? 10,
                fontWeight: override?.bold ? 600 : void 0,
                fill: override?.color ?? labels.color ?? LABEL,
                ...labels.fontFamily ? { fontFamily: labels.fontFamily } : {},
                children: formatLabel(point.value, labels.numberFormat)
              },
              `label:${index}`
            );
          }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("text", { x: cx, y: height - 8, textAnchor: "middle", fontSize: 10, fill: LABEL, children: series.points.map((point) => point.category).join(" · ") })
        ] });
      }
      function lineProps(style, color, width = 1) {
        return {
          stroke: style?.color ?? color,
          strokeWidth: style?.width ?? width,
          ...style?.dash ? { strokeDasharray: style.dash } : {}
        };
      }
      function ChartTitleAndLegend({ title, legend }) {
        return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(import_jsx_runtime4.Fragment, { children: [
          title && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
            "text",
            {
              x: title.x,
              y: title.y,
              textAnchor: "middle",
              fontSize: title.fontSize,
              fontWeight: 600,
              fill: title.color ?? "#333",
              ...title.fontFamily ? { fontFamily: title.fontFamily } : {},
              children: title.text
            }
          ),
          legend?.items.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("g", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("rect", { x: item.swatchX, y: item.swatchY, width: 10, height: 10, rx: 2, fill: item.color }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
              "text",
              {
                x: item.textX,
                y: item.textY,
                fontSize: legend.fontSize,
                fill: legend.color ?? LABEL,
                ...legend.fontFamily ? { fontFamily: legend.fontFamily } : {},
                children: item.name
              }
            )
          ] }, `legend:${index}`))
        ] });
      }
      function XYChart({ model }) {
        const clipId = `pptd-xy-clip-${React3.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
        const { plot, xAxis, yAxis } = model;
        const xText = { fontSize: xAxis.fontSize ?? 9, fill: xAxis.color ?? LABEL, ...xAxis.fontFamily ? { fontFamily: xAxis.fontFamily } : {} };
        const yText = { fontSize: yAxis.fontSize ?? 9, fill: yAxis.color ?? LABEL, ...yAxis.fontFamily ? { fontFamily: yAxis.fontFamily } : {} };
        const tickLabel = (value, format) => format ? formatLabel(value, format) : tickText(value);
        return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("svg", { width: model.width, height: model.height, viewBox: `0 0 ${model.width} ${model.height}`, style: { display: "block" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("defs", { children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("clipPath", { id: clipId, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("rect", { x: plot.left, y: plot.top, width: plot.width, height: plot.height }) }) }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(ChartTitleAndLegend, { title: model.title, legend: model.legend }),
          xAxis.ticks.map((tick) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("g", { children: [
            xAxis.gridLine && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("line", { x1: tick.pos, y1: plot.top, x2: tick.pos, y2: plot.top + plot.height, ...lineProps(xAxis.gridStyle, GRID) }),
            xAxis.label && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("text", { x: tick.pos, y: plot.top + plot.height + 14, textAnchor: "middle", ...xText, children: tickLabel(tick.value, xAxis.numberFormat) })
          ] }, `x:${tick.value}`)),
          yAxis.ticks.map((tick) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("g", { children: [
            yAxis.gridLine && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("line", { x1: plot.left, y1: tick.pos, x2: plot.left + plot.width, y2: tick.pos, ...lineProps(yAxis.gridStyle, GRID) }),
            yAxis.label && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("text", { x: plot.left - 5, y: tick.pos + 3, textAnchor: "end", ...yText, children: tickLabel(tick.value, yAxis.numberFormat) })
          ] }, `y:${tick.value}`)),
          xAxis.axisLine && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("line", { x1: plot.left, y1: plot.top + plot.height, x2: plot.left + plot.width, y2: plot.top + plot.height, ...lineProps(xAxis.axisStyle, "rgba(0,0,0,0.45)") }),
          yAxis.axisLine && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("line", { x1: plot.left, y1: plot.top, x2: plot.left, y2: plot.top + plot.height, ...lineProps(yAxis.axisStyle, "rgba(0,0,0,0.45)") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("g", { clipPath: `url(#${clipId})`, children: model.series.map((series, seriesIndex) => {
            const points = series.kind === "bubble" ? [...series.points].sort((a, b) => (b.r ?? 0) - (a.r ?? 0)) : series.points;
            return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("g", { children: points.map((point, index) => {
              const common = {
                fill: series.color,
                fillOpacity: series.opacity,
                ...series.border ? lineProps(series.border, "#000") : {}
              };
              if (series.kind === "bubble") {
                return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("circle", { cx: point.px, cy: point.py, r: point.r ?? 0, ...common }, index);
              }
              const geo = markerGeometry(series.marker.shape, point.px, point.py, series.marker.size);
              return geo.type === "circle" ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("circle", { cx: geo.cx, cy: geo.cy, r: geo.r, ...common }, index) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("polygon", { points: geo.points, ...common }, index);
            }) }, `${series.name}:${seriesIndex}`);
          }) }),
          model.series.map((series, seriesIndex) => {
            const labels = series.dataLabels;
            if (!labels?.show) return null;
            const fontSize = labels.fontSize ?? 10;
            return series.points.map((point, index) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
              "text",
              {
                x: point.labelX,
                y: series.labelPlacement === "center" ? point.labelY + fontSize / 3 : point.labelY,
                textAnchor: "middle",
                fontSize,
                fill: labels.color ?? LABEL,
                ...labels.fontFamily ? { fontFamily: labels.fontFamily } : {},
                children: formatLabel(point.value, labels.numberFormat)
              },
              `label:${seriesIndex}:${index}`
            ));
          })
        ] });
      }
      function RadarChart({ model }) {
        const { axis } = model;
        const ringText = { fontSize: axis.fontSize ?? 9, fill: axis.color ?? LABEL, ...axis.fontFamily ? { fontFamily: axis.fontFamily } : {} };
        return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("svg", { width: model.width, height: model.height, viewBox: `0 0 ${model.width} ${model.height}`, style: { display: "block" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(ChartTitleAndLegend, { title: model.title, legend: model.legend }),
          axis.gridLine && model.rings.map((ring) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("polygon", { points: ring.points, fill: "none", ...lineProps(axis.gridStyle, GRID) }, `ring:${ring.value}`)),
          axis.axisLine && model.spokes.map((spoke) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("line", { x1: model.cx, y1: model.cy, x2: spoke.x, y2: spoke.y, ...lineProps(axis.axisStyle, GRID) }, `spoke:${spoke.index}`)),
          model.spokes.map((spoke) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("text", { x: spoke.labelX, y: spoke.labelY, textAnchor: spoke.anchor, fontSize: 10, fill: LABEL, children: spoke.label }, `label:${spoke.index}`)),
          axis.label && model.rings.map((ring) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("text", { x: ring.labelX, y: ring.labelY, ...ringText, children: axis.numberFormat ? formatLabel(ring.value, axis.numberFormat) : tickText(ring.value) }, `tick:${ring.value}`)),
          model.series.map((series, seriesIndex) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("g", { children: [
            series.area !== false && series.fills.map((d, index) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("path", { d, fill: series.area ? series.area.color : "none", fillOpacity: series.area ? series.area.opacity : 0, stroke: "none" }, `fill:${index}`)),
            series.outlines.map((d, index) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
              "path",
              {
                d,
                fill: "none",
                stroke: series.color,
                strokeWidth: series.width,
                strokeLinejoin: "round",
                strokeLinecap: "round",
                ...series.dash ? { strokeDasharray: series.dash } : {}
              },
              `line:${index}`
            )),
            series.marker && series.points.map((point, index) => {
              if (!point) return null;
              const geo = markerGeometry(series.marker.shape, point.x, point.y, series.marker.size);
              const common = { fill: series.marker.color, ...series.marker.border ? lineProps(series.marker.border, "#000") : {} };
              return geo.type === "circle" ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("circle", { cx: geo.cx, cy: geo.cy, r: geo.r, ...common }, `m:${index}`) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("polygon", { points: geo.points, ...common }, `m:${index}`);
            }),
            series.dataLabels?.show && series.points.map((point, index) => point && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
              "text",
              {
                x: point.labelX,
                y: point.labelY + (series.dataLabels.fontSize ?? 10) / 3,
                textAnchor: "middle",
                fontSize: series.dataLabels.fontSize ?? 10,
                fill: series.dataLabels.color ?? LABEL,
                ...series.dataLabels.fontFamily ? { fontFamily: series.dataLabels.fontFamily } : {},
                children: formatLabel(point.value, series.dataLabels.numberFormat)
              },
              `v:${index}`
            ))
          ] }, `${series.name}:${seriesIndex}`))
        ] });
      }
      function CandlestickChart({ model }) {
        const { plot } = model;
        const w = (l, c) => ({ stroke: l?.color ?? c, strokeWidth: l?.width ?? 1, ...l?.dash ? { strokeDasharray: l.dash } : {} });
        return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("svg", { width: model.width, height: model.height, viewBox: `0 0 ${model.width} ${model.height}`, style: { display: "block" }, children: [
          model.title && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("text", { x: model.title.x, y: model.title.y, textAnchor: "middle", fontSize: model.title.fontSize, fontWeight: 600, fill: model.title.color ?? "#333", children: model.title.text }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(ChartTitleAndLegend, { legend: model.legend }),
          model.yAxis.ticks.map((t) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("g", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("line", { x1: plot.left, y1: t.pos, x2: plot.left + plot.width, y2: t.pos, stroke: GRID, strokeWidth: 1 }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("text", { x: plot.left - 5, y: t.pos + 3, textAnchor: "end", fontSize: 9, fill: LABEL, children: tickText(t.value) })
          ] }, `y:${t.value}`)),
          model.xLabels.map((l, i) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("text", { x: l.x, y: plot.top + plot.height + 14, textAnchor: "middle", fontSize: 9, fill: LABEL, children: l.text }, `x:${i}`)),
          model.bars.map((b, i) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("g", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("line", { x1: b.cx, y1: b.highY, x2: b.cx, y2: b.lowY, ...w(model.wick, b.color) }),
            b.body ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("rect", { x: b.body.x, y: b.body.y, width: b.body.width, height: b.body.height, fill: b.color, ...b.up ? model.upBorder ? w(model.upBorder, b.color) : {} : model.downBorder ? w(model.downBorder, b.color) : {} }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("circle", { cx: b.cx, cy: b.closeY, r: b.dotR ?? 3, fill: model.wick.color ?? b.color })
          ] }, i))
        ] });
      }
      function useElementSize() {
        const ref = React3.useRef(null);
        const [size, setSize] = React3.useState({ width: 400, height: 240 });
        React3.useEffect(() => {
          const element = ref.current;
          if (!element) return;
          const update = () => {
            const width = element.clientWidth;
            const height = element.clientHeight;
            if (width > 0 && height > 0) setSize({ width, height });
          };
          update();
          if (typeof ResizeObserver === "undefined") return;
          const observer = new ResizeObserver(update);
          observer.observe(element);
          return () => observer.disconnect();
        }, []);
        return { ref, ...size };
      }
      function ChartView({ content, theme }) {
        const kind = chartKindOf(content);
        const { ref, width, height } = useElementSize();
        const model = React3.useMemo(
          () => kind === "classic" || kind === "mixed" ? chartModelOf(content, theme) : [],
          [content, theme, kind]
        );
        const paints = React3.useMemo(
          () => model.flatMap((series) => [series.pattern, ...series.points.map((point) => point.paint?.pattern)]),
          [model]
        );
        const patterns = usePatternDefs(paints);
        const note = (text) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { style: { fontSize: 12, color: "#6b7280", padding: 8 }, children: text });
        const wrap = (body) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { ref, style: { width: "100%", height: "100%", overflow: "hidden" }, children: body });
        if (kind === "scatter" || kind === "bubble") {
          const xy = (kind === "scatter" ? scatterModelOf : bubbleModelOf)(content, theme, { width, height });
          return wrap(xy ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(XYChart, { model: xy }) : note("图表无有效数据"));
        }
        if (kind === "candlestick") {
          const k = candlestickModelOf(content, theme, { width, height });
          return wrap(k ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(CandlestickChart, { model: k }) : note("图表无有效数据"));
        }
        if (kind === "radar") {
          const radar = radarModelOf(content, theme, { width, height });
          return wrap(radar ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(RadarChart, { model: radar }) : note("图表无有效数据"));
        }
        if (!model.length) return note("图表无有效数据");
        const first = model[0].kind;
        const isPie = first === "pie" || first === "doughnut";
        const supported = isPie || model.every((series) => ["bar", "line", "area"].includes(series.kind));
        const fillOf = (paint, color) => {
          const id = paint ? patterns.idOf(paint) : void 0;
          return id ? `url(#${id})` : color;
        };
        return wrap(
          isPie ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(PieChart, { series: model[0], width, height, fillOf, defs: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(PatternDefs, { defs: patterns.defs }) }) : supported ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(CartesianChart, { model, content, width, height, fillOf, defs: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(PatternDefs, { defs: patterns.defs }) }) : note(`${first} 图请在导出后查看精确外观`)
        );
      }

      // client/components/PptdView.tsx
      var import_jsx_runtime5 = require("react/jsx-runtime");
      function PptdView({ page, size, theme, resolveMedia, overlay, className }) {
        const wrapRef = React4.useRef(null);
        const [fit, setFit] = React4.useState({ scale: 1, x: 0, y: 0 });
        const scale = fit.scale;
        React4.useEffect(() => {
          const el = wrapRef.current;
          if (!el) return;
          const update = () => {
            const next = fitCanvas(el.clientWidth, el.clientHeight, size[0], size[1], window.devicePixelRatio || 1);
            if (next) setFit(next);
          };
          update();
          if (typeof ResizeObserver === "undefined") {
            window.addEventListener("resize", update);
            return () => window.removeEventListener("resize", update);
          }
          const ro = new ResizeObserver(update);
          ro.observe(el);
          return () => ro.disconnect();
        }, [size[0], size[1]]);
        const [w, h] = size;
        const bgCss = backgroundToCss(page?.background, theme, resolveMedia);
        const elements = Array.isArray(page?.elements) ? page.elements : [];
        const isSvgPage = page?.pageType === "svg";
        const svgRef = isSvgPage && page?.svgSource?.ref ? page.svgSource.ref : null;
        const svgUrl = canvasMediaUrl(svgRef, resolveMedia);
        return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { ref: wrapRef, className: `pptd-viewport${className ? ` ${className}` : ""}`, children: /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
          "div",
          {
            className: "pptd-canvas",
            style: {
              width: w,
              height: h,
              transform: `translate(${fit.x}px, ${fit.y}px) scale(${scale})`,
              background: bgCss ?? "#FFFFFF"
            },
            children: [
              isSvgPage ? svgUrl ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(SvgPageView, { src: svgUrl, width: w, height: h }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { style: { position: "absolute", inset: 0, ...placeholderBox() }, children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { style: placeholderLabel(), children: "SVG 页：缺少 svgSource.ref" }) }) : elements.map((el, i) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ElementView, { el, theme, resolveMedia }, el.elementId ?? i)),
              overlay
            ]
          }
        ) });
      }
      function SvgPageView({ src, width, height }) {
        const [objectUrl, setObjectUrl] = React4.useState(null);
        const [failed, setFailed] = React4.useState(false);
        React4.useEffect(() => {
          const controller = new AbortController();
          let url = null;
          setObjectUrl(null);
          setFailed(false);
          void fetch(src, { signal: controller.signal }).then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.arrayBuffer();
          }).then((bytes) => {
            if (controller.signal.aborted) return;
            url = URL.createObjectURL(new Blob([bytes], { type: "image/svg+xml" }));
            setObjectUrl(url);
          }).catch((err) => {
            if (!controller.signal.aborted) setFailed(true);
          });
          return () => {
            controller.abort();
            if (url) URL.revokeObjectURL(url);
          };
        }, [src]);
        if (failed) {
          return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { style: { position: "absolute", inset: 0, ...placeholderBox() }, children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { style: placeholderLabel(), children: "SVG 页加载失败" }) });
        }
        return objectUrl ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "img",
          {
            src: objectUrl,
            alt: "",
            draggable: false,
            style: { position: "absolute", inset: 0, width, height, display: "block" },
            className: "pptd-svg-page",
            onError: () => setFailed(true)
          }
        ) : null;
      }
      function ElementView({
        el,
        theme,
        resolveMedia
      }) {
        const b = el.bounds;
        if (!b || b.length !== 4) return null;
        const [x, y, w, h] = b;
        const transforms = [];
        if (el.rotation) transforms.push(`rotate(${el.rotation}deg)`);
        if (el.flip?.[0]) transforms.push("scaleX(-1)");
        if (el.flip?.[1]) transforms.push("scaleY(-1)");
        const style = {
          position: "absolute",
          left: x,
          top: y,
          width: w,
          height: h,
          transform: transforms.length ? transforms.join(" ") : void 0,
          opacity: typeof el.opacity === "number" ? el.opacity : void 0
        };
        const dropShadow = shadowToCss(el.shadow, theme);
        if (dropShadow) style.filter = `drop-shadow(${dropShadow})`;
        const type = el.elementType ?? "text";
        switch (type) {
          case "text":
            return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(TextView, { el, style, theme });
          case "shape":
            return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ShapeView, { el, style, theme, resolveMedia });
          case "line":
            return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(LineView, { el, style, theme });
          case "image":
            return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ImageView, { el, style, resolveMedia });
          case "table":
            return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { style, "data-element-type": type, children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(TableView, { content: el, theme }) });
          case "chart":
            return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { style, "data-element-type": type, children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ChartView, { content: el, theme }) });
          case "placeholder":
            if (typeof el.preview === "string" && el.preview !== "") {
              return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ImageView, { el: { ...el, src: el.preview }, style, resolveMedia, fit: "fill" });
            }
            return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { style: { ...style, ...placeholderBox() }, "data-element-type": type, children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { style: placeholderLabel(), children: typeof el.label === "string" ? el.label : placeholderText(type) }) });
          default:
            return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { style: { ...style, ...placeholderBox() }, "data-element-type": type, children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { style: placeholderLabel(), children: placeholderText(type) }) });
        }
      }
      function TextView({
        el,
        style,
        theme
      }) {
        const content = el.content ?? {};
        const st = resolveTextStyle(content, theme);
        const html = typeof content.text === "string" ? sanitizeHtml(content.text) : "";
        const align = Array.isArray(content.align) ? content.align : [];
        const wrap = typeof content.wrap === "boolean" ? content.wrap : void 0;
        const css = textStyleToCss(st, align, wrap);
        const textShadow = shadowToCss(content.shadow, theme);
        if (textShadow) css.textShadow = textShadow;
        const outline = content.outline;
        const outlineColor = outline ? resolveColor(outline.color, theme) : void 0;
        if (outline && typeof outline.width === "number" && outline.width > 0 && outlineColor) {
          css.WebkitTextStroke = `${outline.width}px ${outlineColor}`;
        }
        const gradient = content.gradient ? fillToCss(content.gradient, theme) : void 0;
        const inner = gradient ? { backgroundImage: gradient, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" } : void 0;
        return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { style: { ...style, ...css }, className: "pptd-text", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { style: inner, className: gradient ? "pptd-text-gradient" : void 0, dangerouslySetInnerHTML: { __html: html } }) });
      }
      var PRESET_POLYGONS = {
        triangle: "polygon(50% 0, 100% 100%, 0 100%)",
        rtTriangle: "polygon(0 0, 100% 100%, 0 100%)",
        diamond: "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)",
        parallelogram: "polygon(25% 0, 100% 0, 75% 100%, 0 100%)",
        pentagon: "polygon(50% 0, 100% 38%, 82% 100%, 18% 100%, 0 38%)",
        hexagon: "polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)"
      };
      function customGeometryOf(el) {
        const vb = el.viewBox;
        const d = el.path;
        if (!Array.isArray(vb) || vb.length < 2 || typeof d !== "string" || d.trim() === "") return null;
        const w = Number(vb[0]);
        const h = Number(vb[1]);
        if (!(w > 0) || !(h > 0)) return null;
        return { w, h, d };
      }
      function ShapeView({
        el,
        style,
        theme,
        resolveMedia
      }) {
        const shapeName = el.shapeName ?? "rect";
        const clipId = `pptd-clip-${React4.useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
        const fillCss = fillToCss(el.fill, theme, resolveMedia);
        const borderCss = borderToCss(el.border, theme);
        const custom = shapeName === "custom" ? customGeometryOf(el) : null;
        const polygon = PRESET_POLYGONS[shapeName];
        const css = {
          background: fillCss,
          // 裁切后的形状边框无法沿轮廓描出，只给矩形与椭圆画 CSS 边框。
          border: custom || polygon ? void 0 : borderCss,
          borderRadius: shapeName === "ellipse" ? "50%" : void 0,
          clipPath: custom ? `url(#${clipId})` : polygon
        };
        const content = el.content ?? {};
        const hasText = typeof content.text === "string" && content.text.length > 0;
        const align = Array.isArray(content.align) ? content.align : [];
        const wrap = typeof content.wrap === "boolean" ? content.wrap : void 0;
        const textCss = hasText ? { ...shapeTextWrap(), ...textStyleToCss(resolveTextStyle(content, theme), align, wrap, "center") } : void 0;
        return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { style: { ...style, ...css }, className: "pptd-shape", "data-shape": shapeName, children: [
          custom ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("svg", { width: "0", height: "0", style: { position: "absolute" }, "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("clipPath", { id: clipId, clipPathUnits: "objectBoundingBox", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("path", { d: custom.d, clipRule: "evenodd", transform: `scale(${1 / custom.w} ${1 / custom.h})` }) }) }) : null,
          hasText ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { style: textCss, className: "pptd-text", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { dangerouslySetInnerHTML: { __html: sanitizeHtml(String(content.text)) } }) }) : null
        ] });
      }
      function LineView({
        el,
        style,
        theme
      }) {
        const viewBox = Array.isArray(el.viewBox) && el.viewBox.length === 2 ? el.viewBox : null;
        const pointsRaw = typeof el.points === "string" ? el.points : "";
        const pts = pointsRaw.trim().split(/\s+/).map((pair) => {
          const [x, y] = pair.split(",").map(Number);
          return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
        }).filter((p) => p !== null);
        if (!viewBox || pts.length < 2) {
          return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { style: { ...style, borderTop: `2px solid #1A1A1A`, height: 0 }, className: "pptd-line" });
        }
        const curve = typeof el.curve === "string" ? el.curve : "round";
        const d = pathFromPoints(pts, curve);
        const borderCss = borderToCss(el.border, theme) ?? "1px solid #1A1A1A";
        const borderMatch = borderCss.match(/^([\d.]+)px\s+(\S+)\s+(.+)$/);
        const gradientId = `pptd-stroke-${React4.useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
        const gradient = strokeGradientOf(el.border, viewBox, theme);
        return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
          "svg",
          {
            className: "pptd-line",
            style,
            viewBox: `0 0 ${viewBox[0]} ${viewBox[1]}`,
            preserveAspectRatio: "none",
            fill: "none",
            children: [
              gradient ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("defs", { children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("linearGradient", { id: gradientId, gradientUnits: "userSpaceOnUse", x1: gradient.x1, y1: gradient.y1, x2: gradient.x2, y2: gradient.y2, children: gradient.stops.map((s, i) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("stop", { offset: s.offset, stopColor: s.color }, i)) }) }) : null,
              /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
                "path",
                {
                  d,
                  stroke: gradient ? `url(#${gradientId})` : borderMatch ? borderMatch[3] : "#1A1A1A",
                  strokeWidth: borderMatch ? Number(borderMatch[1]) : 1
                }
              )
            ]
          }
        );
      }
      function strokeGradientOf(border, viewBox, theme) {
        if (!border || typeof border !== "object") return null;
        const g = border.gradient;
        if (!g || !Array.isArray(g.stops)) return null;
        const stops = g.stops.map((s) => {
          const st = s;
          const color = resolveColor(st.color, theme);
          return color && typeof st.position === "number" ? { offset: st.position, color } : null;
        }).filter((s) => s !== null);
        if (stops.length < 2) return null;
        const rad = (typeof g.angle === "number" ? g.angle : 0) * Math.PI / 180;
        const [w, h] = viewBox;
        const dx = Math.cos(rad) * w / 2;
        const dy = Math.sin(rad) * h / 2;
        return { x1: w / 2 - dx, y1: h / 2 - dy, x2: w / 2 + dx, y2: h / 2 + dy, stops };
      }
      function ImageView({
        el,
        style,
        resolveMedia,
        fit = "cover"
      }) {
        const raw = el.src ?? el.content?.src;
        const src = canvasMediaUrl(raw, resolveMedia);
        const [failedSrc, setFailedSrc] = React4.useState(null);
        const failed = Boolean(src) && failedSrc === src;
        if (!src || failed) {
          return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { style: { ...style, ...placeholderBox() }, children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { style: placeholderLabel(), children: failed ? "图片加载失败" : "图片" }) });
        }
        return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "img",
          {
            src,
            alt: "",
            draggable: false,
            style: { ...style, objectFit: fit, display: "block" },
            className: "pptd-image",
            onError: () => setFailedSrc(src ?? null)
          }
        );
      }
      function textStyleToCss(st, align, wrap, defaultV = "flex-start") {
        const css = {
          fontSize: typeof st.fontSize === "number" ? st.fontSize : void 0,
          color: typeof st.color === "string" ? st.color : void 0,
          fontFamily: typeof st.fontFamily === "string" ? st.fontFamily : void 0,
          lineHeight: typeof st.lineHeight === "number" ? st.lineHeight : void 0,
          fontWeight: st.bold ? 700 : void 0,
          fontStyle: st.italic ? "italic" : void 0,
          letterSpacing: typeof st.letterSpacing === "number" ? st.letterSpacing : void 0,
          background: typeof st.backgroundColor === "string" ? st.backgroundColor : void 0,
          // 宽高由外层 style（bounds）给定，这里绝不能 100%——会把元素撑成整个画布。
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          whiteSpace: wrap === false ? "nowrap" : "pre-wrap",
          wordBreak: "break-word",
          // 与 PPTX 文本框内边距一致：未写 padding 取 Office 默认 [3.6, 7.2, 3.6, 7.2]。
          padding: (Array.isArray(st.padding) && st.padding.length === 4 ? st.padding : [3.6, 7.2, 3.6, 7.2]).map((v2) => `${v2}px`).join(" ")
        };
        const v = align[1];
        if (v === "middle") css.justifyContent = "center";
        else if (v === "bottom") css.justifyContent = "flex-end";
        else css.justifyContent = defaultV;
        const h = align[0];
        if (h === "center" || h === "right" || h === "left" || h === "justify") css.textAlign = h;
        else if (h === "distributed") {
          css.textAlign = "justify";
          css.textAlignLast = "justify";
        }
        return css;
      }
      function placeholderBox() {
        return {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "repeating-linear-gradient(45deg,#e5e7eb,#e5e7eb 8px,#f3f4f6 8px,#f3f4f6 16px)",
          border: "1px dashed #9ca3af",
          color: "#6b7280",
          fontSize: 12,
          overflow: "hidden"
        };
      }
      function placeholderLabel() {
        return { padding: "2px 6px", background: "rgba(255,255,255,.7)", borderRadius: 3 };
      }
      function placeholderText(type) {
        const map = {
          table: "表格",
          chart: "图表",
          icon: "图标",
          smartArt: "SmartArt 图示",
          group: "组合",
          media: "媒体",
          placeholder: "占位内容"
        };
        return map[type] ?? `${type}（暂不支持渲染）`;
      }
      function shapeTextWrap() {
        return {
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          padding: 4,
          boxSizing: "border-box"
        };
      }

      // client/components/ThumbStrip.tsx
      var import_jsx_runtime6 = require("react/jsx-runtime");
      function ThumbStrip({ store, headerAction }) {
        const state = React5.useSyncExternalStore(store.subscribe, store.getSnapshot);
        const [drag, setDrag] = React5.useState({ fromPath: null, overIndex: null });
        const pages = state.deckPages;
        const size = state.deck?.size ?? [960, 540];
        const theme = deckTheme(state.deck);
        if (!pages.length) {
          return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "ppt-thumbs", children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "ppt-thumbs-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
                "button",
                {
                  type: "button",
                  className: "ppt-btn",
                  onClick: () => void store.actions.addPage(),
                  title: "在末尾新建一页空白页",
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(NewPageGlyph, { size: 13 }),
                    " 新页"
                  ]
                }
              ),
              headerAction
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "ppt-thumbs-empty", children: "还没有页面；先点上面加一张。" })
          ] });
        }
        const dropAt = (toIndex) => {
          if (!drag.fromPath) return;
          void store.actions.movePage(drag.fromPath, toIndex);
          setDrag({ fromPath: null, overIndex: null });
        };
        const renderGap = (index) => {
          const over = drag.overIndex === index;
          return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            "div",
            {
              className: `ppt-thumb-gap${over ? " ppt-thumb-gap-over" : ""}`,
              onDragOver: (e) => {
                if (!drag.fromPath) return;
                e.preventDefault();
                setDrag((d) => d.overIndex === index ? d : { ...d, overIndex: index });
              },
              onDrop: (e) => {
                e.preventDefault();
                dropAt(index);
              },
              "aria-hidden": true
            },
            `gap-${index}`
          );
        };
        return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "ppt-thumbs", children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "ppt-thumbs-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
              "button",
              {
                type: "button",
                className: "ppt-btn",
                onClick: () => void store.actions.addPage(),
                title: "在末尾新建一页空白页",
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(NewPageGlyph, { size: 13 }),
                  " 新页"
                ]
              }
            ),
            headerAction
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "ppt-thumblist", role: "list", children: pages.map((pagePath, index) => {
            const ast = state.pagesAst[index];
            const pageNo = index + 1;
            const active = index === state.currentPage;
            return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(React5.Fragment, { children: [
              index === 0 ? renderGap(0) : null,
              /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
                "div",
                {
                  role: "listitem",
                  className: `ppt-thumbrow${active ? " ppt-thumbrow-on" : ""}${drag.fromPath === pagePath ? " ppt-thumbrow-dragging" : ""}`,
                  draggable: true,
                  onDragStart: (e) => {
                    e.dataTransfer.setData("text/ppt-page-path", pagePath);
                    e.dataTransfer.effectAllowed = "move";
                    setDrag({ fromPath: pagePath, overIndex: null });
                  },
                  onDragEnd: () => setDrag({ fromPath: null, overIndex: null }),
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
                      "button",
                      {
                        type: "button",
                        className: "ppt-thumb",
                        onClick: () => store.actions.setPage(index),
                        title: `第 ${pageNo} 页（${pagePath}）`,
                        "aria-pressed": active,
                        children: [
                          ast ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
                            PptdView,
                            {
                              page: ast.page,
                              size,
                              theme,
                              resolveMedia: (src) => store.actions.mediaUrl(src),
                              className: "ppt-thumb-pptd"
                            }
                          ) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ThumbAstLoader, { pageIndex: index, store, label: `第 ${pageNo} 页` }),
                          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "ppt-thumb-num", "aria-hidden": "true", children: pageNo })
                        ]
                      }
                    ),
                    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "ppt-thumb-actions", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
                        "button",
                        {
                          type: "button",
                          className: "ppt-thumb-action",
                          onClick: () => void store.actions.duplicatePage(pagePath),
                          title: "复制这一页",
                          "aria-label": `复制第 ${pageNo} 页`,
                          children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(DuplicateGlyph, { size: 13 })
                        }
                      ),
                      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
                        "button",
                        {
                          type: "button",
                          className: "ppt-thumb-action",
                          disabled: pages.length <= 1,
                          onClick: () => {
                            if (window.confirm(`删除第 ${pageNo} 页？可在「版本历史」里恢复。`)) {
                              void store.actions.removePage(pagePath);
                            }
                          },
                          title: pages.length <= 1 ? "仅剩一页" : "删除这一页",
                          "aria-label": `删除第 ${pageNo} 页`,
                          children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(TrashGlyph, { size: 13 })
                        }
                      )
                    ] })
                  ]
                }
              ),
              renderGap(index + 1)
            ] }, pagePath);
          }) })
        ] });
      }
      function ThumbAstLoader({
        pageIndex,
        store,
        label
      }) {
        const ref = React5.useRef(null);
        React5.useEffect(() => {
          const el = ref.current;
          if (!el) return;
          const load = () => void store.actions.ensurePageAst(pageIndex);
          if (typeof IntersectionObserver === "undefined") {
            load();
            return;
          }
          const io = new IntersectionObserver((entries) => {
            if (entries.some((e) => e.isIntersecting)) {
              io.disconnect();
              load();
            }
          });
          io.observe(el);
          return () => io.disconnect();
        }, [pageIndex, store]);
        return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { ref, className: "ppt-thumb-preview-placeholder", children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "ppt-thumb-skeleton", "aria-hidden": "true" }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "ppt-thumb-label", children: label })
        ] });
      }

      // client/components/Stage.tsx
      var React8 = __toESM(require("react"), 1);

      // client/components/TextEditor.tsx
      var React6 = __toESM(require("react"), 1);

      // client/render/text-markup.ts
      function hasRichMarkup(text) {
        const re = /<\/?([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g;
        let m;
        while ((m = re.exec(text)) !== null) {
          if (!/^(p|br)$/i.test(m[1])) return true;
          if (m[2].replace(/\//g, "").trim() !== "") return true;
        }
        return false;
      }
      function markupToPlain(text) {
        return text.replace(/\r\n?/g, "\n").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p\s*>\s*<p[^>]*>/gi, "\n").replace(/<\/?p[^>]*>/gi, "").replace(/<[^>]*>/g, "").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&");
      }
      function plainToMarkup(text) {
        const lines = text.replace(/\r\n?/g, "\n").split("\n");
        while (lines.length > 1 && lines[lines.length - 1].trim() === "") lines.pop();
        return lines.map((line) => `<p>${escapeHtml2(line)}</p>`).join("");
      }
      function textEditorModel(raw) {
        const rich = hasRichMarkup(raw);
        return {
          display: rich ? raw : markupToPlain(raw),
          rich,
          commit: (typed) => rich ? typed : plainToMarkup(typed)
        };
      }
      function escapeHtml2(s) {
        return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      }

      // client/components/TextEditor.tsx
      var import_jsx_runtime7 = require("react/jsx-runtime");
      function TextEditor({
        store,
        elementId,
        onDone
      }) {
        const state = React6.useSyncExternalStore(store.subscribe, store.getSnapshot);
        const page = state.currentPageData ?? null;
        const target = Array.isArray(page?.elements) ? page.elements.find((e) => e.elementId === elementId) : void 0;
        const rawText = String(target?.content?.text ?? "");
        const editor = textEditorModel(rawText);
        const ref = React6.useRef(null);
        const [committed, setCommitted] = React6.useState(false);
        React6.useEffect(() => {
          const el = ref.current;
          if (!el) return;
          el.focus();
          const range = document.createRange();
          range.selectNodeContents(el);
          const sel = window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(range);
        }, []);
        if (!target || !target.bounds) return null;
        const [x, y, w, h] = target.bounds;
        const align = target.content?.align;
        const justifyContent = align?.[0] === "center" ? "center" : align?.[0] === "right" ? "flex-end" : "flex-start";
        const alignItems = align?.[1] === "middle" ? "center" : align?.[1] === "bottom" ? "flex-end" : "flex-start";
        const fontSize = typeof target.content?.fontSize === "number" ? target.content.fontSize : void 0;
        const commit = async (text) => {
          if (committed) return;
          if (text === editor.display) {
            onDone();
            return;
          }
          setCommitted(true);
          const nextValue = editor.commit(text);
          if (nextValue === rawText) {
            onDone();
            return;
          }
          const ok = await store.actions.updateElement(elementId, { content: { ...target.content ?? {}, text: nextValue } });
          if (ok) onDone();
          else setCommitted(false);
        };
        return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
          "div",
          {
            ref,
            role: "textbox",
            "aria-multiline": "true",
            "aria-label": `编辑 ${elementId}`,
            contentEditable: true,
            suppressContentEditableWarning: true,
            className: "ppt-textedit",
            style: { left: x, top: y, width: w, height: h, justifyContent, alignItems, fontSize },
            onBlur: () => {
              const el = ref.current;
              if (el) void commit(el.innerText);
            },
            onKeyDown: (e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                onDone();
                return;
              }
              if ((e.key === "Enter" || e.key === "NumpadEnter") && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                const el = ref.current;
                if (el) void commit(el.innerText);
              }
            },
            children: editor.display
          }
        );
      }

      // client/components/PathDrawOverlay.tsx
      var React7 = __toESM(require("react"), 1);
      var import_jsx_runtime8 = require("react/jsx-runtime");
      var MIN_SAMPLE_STEP_PT = 6;
      function toPt(e, size) {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        const x = (e.clientX - rect.left) * (size[0] / rect.width);
        const y = (e.clientY - rect.top) * (size[1] / rect.height);
        return [Math.max(0, Math.min(size[0], x)), Math.max(0, Math.min(size[1], y))];
      }
      function pointsAttr(points) {
        return points.map((p) => `${p[0]},${p[1]}`).join(" ");
      }
      function PathDrawOverlay({ size, active, recorded, onCommit, onCancel }) {
        const pointsRef = React7.useRef([]);
        const [live, setLive] = React7.useState([]);
        const [w, h] = size;
        React7.useEffect(() => {
          if (!active) {
            pointsRef.current = [];
            setLive([]);
          }
        }, [active]);
        React7.useEffect(() => {
          if (!active) return;
          const onKeyDown = (e) => {
            if (e.key === "Escape") onCancel();
          };
          window.addEventListener("keydown", onKeyDown);
          return () => window.removeEventListener("keydown", onKeyDown);
        }, [active, onCancel]);
        const releaseCapture = (e) => {
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
          }
        };
        return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(import_jsx_runtime8.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(
            "svg",
            {
              className: `ppt-pathdraw${active ? " ppt-pathdraw-active" : ""}`,
              viewBox: `0 0 ${w} ${h}`,
              preserveAspectRatio: "none",
              onPointerDown: (e) => {
                if (!active || e.button !== 0) return;
                e.preventDefault();
                e.stopPropagation();
                const p = toPt(e, size);
                if (!p) return;
                pointsRef.current = [p];
                setLive([p]);
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                }
              },
              onPointerMove: (e) => {
                if (!active) return;
                const pts = pointsRef.current;
                if (!pts.length) return;
                const p = toPt(e, size);
                if (!p) return;
                const last = pts[pts.length - 1];
                if (Math.hypot(p[0] - last[0], p[1] - last[1]) < MIN_SAMPLE_STEP_PT) return;
                pts.push(p);
                setLive(pts.slice());
              },
              onPointerUp: (e) => {
                if (!active) return;
                const pts = pointsRef.current;
                if (!pts.length) return;
                pointsRef.current = [];
                setLive([]);
                releaseCapture(e);
                onCommit(pts);
              },
              onPointerCancel: (e) => {
                pointsRef.current = [];
                setLive([]);
                releaseCapture(e);
              },
              children: [
                recorded && recorded.length >= 2 ? /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(import_jsx_runtime8.Fragment, { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("polyline", { className: "ppt-pathdraw-recorded", points: pointsAttr(recorded) }),
                  /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("circle", { className: "ppt-pathdraw-dot", cx: recorded[0][0], cy: recorded[0][1], r: 5 }),
                  /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("circle", { className: "ppt-pathdraw-dot", cx: recorded[recorded.length - 1][0], cy: recorded[recorded.length - 1][1], r: 5 })
                ] }) : null,
                active && live.length >= 2 ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("polyline", { className: "ppt-pathdraw-live", points: pointsAttr(live) }) : null
              ]
            }
          ),
          active ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { className: "ppt-pathdraw-hint", children: "按住拖出路线，松手记意图，Esc 取消" }) : null
        ] });
      }

      // client/intent.ts
      function colorOf(value) {
        if (typeof value === "string" && value) return value;
        if (value && typeof value === "object") {
          const c = value.color;
          if (typeof c === "string" && c) return c;
        }
        return void 0;
      }
      function collectSnapshot(el, pageAnimations) {
        const snap = {};
        if (el.elementType) snap.elementType = el.elementType;
        if (Array.isArray(el.bounds) && el.bounds.length === 4) snap.bounds = [...el.bounds];
        const fontSize = el.content?.fontSize;
        if (typeof fontSize === "number") snap.fontSize = fontSize;
        const color = colorOf(el.content?.color) ?? colorOf(el.fill);
        if (color) snap.color = color;
        const raw = el.content?.text;
        if (typeof raw === "string") {
          const plain = raw.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
          if (plain) snap.text = plain.length > 40 ? `${plain.slice(0, 40)}…` : plain;
        }
        const effects = (pageAnimations ?? []).filter((a) => a.elementId === el.elementId && typeof a.effect === "string" && a.effect).map((a) => a.effect);
        if (effects.length) snap.animations = effects;
        return snap;
      }
      function referenceIntent(pageIndex, el, note, pageAnimations) {
        if (!el.elementId) return null;
        const intent = {
          kind: "reference",
          page: pageIndex + 1,
          elementId: el.elementId,
          snapshot: collectSnapshot(el, pageAnimations)
        };
        const trimmed = (note ?? "").trim();
        if (trimmed) intent.note = trimmed;
        return intent;
      }
      function moveIntent(pageIndex, el, to, size) {
        if (!el.elementId || !Array.isArray(el.bounds) || el.bounds.length !== 4) return null;
        const from = [...el.bounds];
        const next = [Math.round(to[0]), Math.round(to[1]), from[2], from[3]];
        if (next[0] < 0 || next[1] < 0 || next[0] + next[2] > size[0] || next[1] + next[3] > size[1]) {
          return null;
        }
        return {
          kind: "move",
          page: pageIndex + 1,
          elementId: el.elementId,
          from,
          to: next,
          snapshot: { elementType: el.elementType, bounds: from }
        };
      }
      var MOTION_PATH_MAX_POINTS = 12;
      function pointToSegmentDistance(p, a, b) {
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len2 = dx * dx + dy * dy;
        if (len2 === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
        const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
        return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
      }
      function rdp(points, tol = 4) {
        const n = points.length;
        if (n <= 2) return points.map((p) => [p[0], p[1]]);
        const keep = new Uint8Array(n);
        keep[0] = 1;
        keep[n - 1] = 1;
        const stack = [[0, n - 1]];
        while (stack.length) {
          const [a, b] = stack.pop();
          let maxDist = 0;
          let index = -1;
          for (let i = a + 1; i < b; i += 1) {
            const d = pointToSegmentDistance(points[i], points[a], points[b]);
            if (d > maxDist) {
              maxDist = d;
              index = i;
            }
          }
          if (index !== -1 && maxDist > tol) {
            keep[index] = 1;
            stack.push([a, index], [index, b]);
          }
        }
        const out = [];
        for (let i = 0; i < n; i += 1) if (keep[i]) out.push([points[i][0], points[i][1]]);
        return out;
      }
      function resampleByArcLength(points, n) {
        if (points.length <= n) return points.map((p) => [Math.round(p[0]), Math.round(p[1])]);
        const cum = [0];
        for (let i = 1; i < points.length; i += 1) {
          cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
        }
        const total = cum[cum.length - 1];
        if (total === 0) return [];
        const out = [];
        let j = 0;
        for (let k = 0; k < n; k += 1) {
          const target = total * k / (n - 1);
          while (j < points.length - 2 && cum[j + 1] < target) j += 1;
          const seg = cum[j + 1] - cum[j];
          const t = seg > 0 ? (target - cum[j]) / seg : 0;
          out.push([
            Math.round(points[j][0] + (points[j + 1][0] - points[j][0]) * t),
            Math.round(points[j][1] + (points[j + 1][1] - points[j][1]) * t)
          ]);
        }
        return out;
      }
      function motionPathIntent(pageIndex, el, points) {
        if (!el.elementId || !Array.isArray(points) || points.length < 2) return null;
        const simplified = rdp(points, 4);
        if (simplified.length < 2) return null;
        const finalPoints = simplified.length > MOTION_PATH_MAX_POINTS ? resampleByArcLength(simplified, MOTION_PATH_MAX_POINTS) : simplified.map((p) => [Math.round(p[0]), Math.round(p[1])]);
        if (finalPoints.length < 2) return null;
        if (!finalPoints.some((p) => p[0] !== finalPoints[0][0] || p[1] !== finalPoints[0][1])) return null;
        const snapshot = { elementType: el.elementType };
        if (Array.isArray(el.bounds) && el.bounds.length === 4) snapshot.bounds = [...el.bounds];
        return { kind: "motion-path", page: pageIndex + 1, elementId: el.elementId, points: finalPoints, snapshot };
      }
      function screenDeltaToPt(delta, scale) {
        return scale > 0 ? delta / scale : delta;
      }
      function intentLabel(entry) {
        const head = `第${entry.page}页 ${entry.elementId}`;
        if (entry.kind === "move" && entry.from && entry.to) {
          return `${head}：移到 (${entry.to[0]}, ${entry.to[1]})（原 ${entry.from[0]}, ${entry.from[1]}）`;
        }
        if (entry.kind === "motion-path") {
          return `${head}：运动路线 ${entry.points?.length ?? 0} 个途经点`;
        }
        return entry.note ? `${head}：${entry.note}` : head;
      }
      function serializeIntents(project, size, intents) {
        const clean = intents.map((entry) => {
          const { id: _id, ...rest } = entry;
          const out = { ...rest };
          if (out.note !== void 0 && !out.note.trim()) delete out.note;
          return out;
        });
        const payload = { v: "deck-intent/v1", project, size, intents: clean };
        return "```json\n" + JSON.stringify(payload, null, 2) + "\n```";
      }
      function intentSummary(project, intents) {
        const first = intents.find((i) => i.note?.trim());
        const body = first?.note?.trim() || intents.map((i) => `第${i.page}页 ${i.elementId}`).join("；");
        return {
          label: "deck-intent",
          title: intents.length === 1 ? "1 条修改意图" : `${intents.length} 条修改意图`,
          detail: project,
          body: body.length > 80 ? `${body.slice(0, 80)}…` : body
        };
      }

      // client/components/Stage.tsx
      var import_jsx_runtime9 = require("react/jsx-runtime");
      function Stage({ store }) {
        const state = React8.useSyncExternalStore(store.subscribe, store.getSnapshot);
        const [editing, setEditing] = React8.useState(null);
        const [pathMode, setPathMode] = React8.useState(false);
        const [pathTarget, setPathTarget] = React8.useState(null);
        React8.useEffect(() => {
          if (state.activeKey) void store.actions.ensurePageLoaded();
        }, [state.activeKey, state.currentPage, store]);
        React8.useEffect(() => {
          setEditing(null);
          setPathMode(false);
          setPathTarget(null);
        }, [state.activeKey, state.currentPage]);
        if (!state.activeKey) return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "ppt-stage ppt-stage-empty" });
        const size = state.deck?.size ?? [960, 540];
        const theme = deckTheme(state.deck);
        const page = state.currentPageData ?? null;
        const elements = Array.isArray(page?.elements) ? page.elements : [];
        const selectedId = state.selection?.ids[0] ?? null;
        const recordedPath = selectedId ? state.intents.find(
          (i) => i.kind === "motion-path" && i.page === state.currentPage + 1 && i.elementId === selectedId
        )?.points ?? null : null;
        return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "ppt-stage", "data-page": state.currentPage + 1, children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
          PptdView,
          {
            page,
            size,
            theme,
            resolveMedia: (src) => store.actions.mediaUrl(src),
            className: "ppt-stage-pptd",
            overlay: /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
              /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
                ElementOverlay,
                {
                  elements,
                  selection: state.selection,
                  dragDisabled: editing !== null || pathMode,
                  onSelect: (ids) => store.actions.setSelection(ids),
                  onEnterEdit: (elementId) => setEditing(elementId),
                  onIntent: (elementId) => store.actions.addIntent(void 0, elementId),
                  onMoveIntent: (elementId, to) => store.actions.addMoveIntent(elementId, to),
                  onDrawPath: (elementId) => {
                    setPathTarget(elementId);
                    setPathMode(true);
                    store.actions.setSelection([elementId]);
                  }
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
                PathDrawOverlay,
                {
                  size,
                  active: pathMode,
                  recorded: recordedPath,
                  onCommit: (points) => {
                    setPathMode(false);
                    const target = pathTarget;
                    setPathTarget(null);
                    if (!target) return;
                    const entryId = store.actions.addMotionPathIntent(target, points);
                    if (entryId === null) store.actions.toast("路线太短或元素不在当前页，没记这条意图", "error");
                    else store.actions.toast("已记一条运动路线意图", "info");
                  },
                  onCancel: () => {
                    setPathMode(false);
                    setPathTarget(null);
                  }
                }
              ),
              editing ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(TextEditor, { store, elementId: editing, onDone: () => setEditing(null) }) : null
            ] })
          }
        ) });
      }
      var DRAG_THRESHOLD_PX = 3;
      function parseCanvasScale(target) {
        const canvas = target.closest(".pptd-canvas");
        if (!canvas) return 1;
        const transform = getComputedStyle(canvas).transform;
        if (!transform || transform === "none") return 1;
        const match = transform.match(/matrix\(([^)]+)\)/);
        if (!match) return 1;
        const a = Number.parseFloat(match[1].split(",")[0] ?? "");
        return Number.isFinite(a) && a > 0 ? a : 1;
      }
      function ElementOverlay({
        elements,
        selection,
        dragDisabled,
        onSelect,
        onEnterEdit,
        onIntent,
        onMoveIntent,
        onDrawPath
      }) {
        const selectedId = selection && selection.ids.length ? selection.ids[0] : null;
        const dragRef = React8.useRef(null);
        const suppressClickIdRef = React8.useRef(null);
        const endDrag = (e, commit) => {
          const drag = dragRef.current;
          if (!drag || drag.pointerId !== e.pointerId) return;
          if (commit && drag.active) {
            const dx = screenDeltaToPt(e.clientX - drag.startClientX, drag.scale);
            const dy = screenDeltaToPt(e.clientY - drag.startClientY, drag.scale);
            e.currentTarget.style.transform = "";
            suppressClickIdRef.current = drag.id;
            onMoveIntent(drag.id, [drag.origX + dx, drag.origY + dy, drag.w, drag.h]);
          } else if (drag.active) {
            e.currentTarget.style.transform = "";
          }
          dragRef.current = null;
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
          }
        };
        return (
          // 容器接收「点空白」→ 取消选择；元素框自己 stopPropagation，不会误触取消。
          // 容器要 pointer-events:auto 才收得到空白点击（样式里 overlay 默认 none，这里覆盖）。
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
            "div",
            {
              className: "ppt-overlay ppt-overlay-active",
              "aria-hidden": false,
              onClick: (e) => {
                if (e.target === e.currentTarget) onSelect([]);
              },
              children: elements.map((el) => {
                const id = el.elementId;
                const bounds = el.bounds;
                if (!id || !bounds || bounds.length !== 4) return null;
                const [x, y, w, h] = bounds;
                const isSel = selectedId === id;
                const isText = el.elementType === "text";
                const draggable = isSel && !dragDisabled;
                return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
                  "div",
                  {
                    role: "button",
                    tabIndex: 0,
                    "aria-pressed": isSel,
                    "data-element-id": id,
                    "data-element-type": el.elementType || "",
                    className: `ppt-element${isSel ? " ppt-element-on" : ""}${isText ? " ppt-element-text" : ""}${draggable ? " ppt-element-draggable" : ""}`,
                    style: { left: x, top: y, width: w, height: h, touchAction: draggable ? "none" : void 0 },
                    onClick: (e) => {
                      e.stopPropagation();
                      if (suppressClickIdRef.current === id) {
                        suppressClickIdRef.current = null;
                        return;
                      }
                      onSelect([id]);
                    },
                    onDoubleClick: (e) => {
                      e.stopPropagation();
                      if (isText) onEnterEdit(id);
                    },
                    onPointerDown: (e) => {
                      if (!draggable || e.button !== 0) return;
                      e.preventDefault();
                      e.stopPropagation();
                      dragRef.current = {
                        id,
                        pointerId: e.pointerId,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: x,
                        origY: y,
                        w,
                        h,
                        scale: parseCanvasScale(e.currentTarget),
                        active: false
                      };
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                      }
                    },
                    onPointerMove: (e) => {
                      const drag = dragRef.current;
                      if (!drag || drag.id !== id || drag.pointerId !== e.pointerId) return;
                      const dxScreen = e.clientX - drag.startClientX;
                      const dyScreen = e.clientY - drag.startClientY;
                      if (!drag.active) {
                        if (Math.hypot(dxScreen, dyScreen) < DRAG_THRESHOLD_PX) return;
                        drag.active = true;
                      }
                      const dx = screenDeltaToPt(dxScreen, drag.scale);
                      const dy = screenDeltaToPt(dyScreen, drag.scale);
                      e.currentTarget.style.transform = `translate(${dx}px, ${dy}px)`;
                    },
                    onPointerUp: (e) => endDrag(e, true),
                    onPointerCancel: (e) => endDrag(e, false),
                    "aria-label": elementLabel(el),
                    title: isText ? "双击、Enter 或 F2 改字；选中后可拖动记移动意图" : isSel ? "拖动以记录移动意图（不会直接改工程）" : void 0,
                    onKeyDown: (e) => {
                      if (e.key === "Enter" || e.key === "F2") {
                        e.preventDefault();
                        onSelect([id]);
                        if (isText) onEnterEdit(id);
                      } else if (e.key === " ") {
                        e.preventDefault();
                        onSelect([id]);
                      }
                    },
                    children: isSel ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
                        "button",
                        {
                          type: "button",
                          className: "ppt-element-intent",
                          title: "把这个元素记成一条修改意图（执行交给 AI）",
                          onClick: (e) => {
                            e.stopPropagation();
                            onIntent(id);
                          },
                          onPointerDown: (e) => e.stopPropagation(),
                          onDoubleClick: (e) => e.stopPropagation(),
                          children: "记意图"
                        }
                      ),
                      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
                        "button",
                        {
                          type: "button",
                          className: "ppt-element-intent ppt-element-path",
                          title: "手画一条运动路线，记成意图（执行交给 AI）",
                          onClick: (e) => {
                            e.stopPropagation();
                            onDrawPath(id);
                          },
                          onPointerDown: (e) => e.stopPropagation(),
                          onDoubleClick: (e) => e.stopPropagation(),
                          children: "画路线"
                        }
                      )
                    ] }) : null
                  },
                  id
                );
              })
            }
          )
        );
      }
      var TYPE_NAMES = {
        text: "文本",
        shape: "形状",
        line: "线条",
        image: "图片",
        icon: "图标",
        table: "表格",
        chart: "图表"
      };
      function elementLabel(el) {
        const kind = TYPE_NAMES[el.elementType ?? ""] ?? "元素";
        const raw = el.content?.text;
        const text = typeof raw === "string" ? raw.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() : "";
        if (text) return `${kind}：${text.length > 20 ? `${text.slice(0, 20)}…` : text}`;
        return `${kind} ${el.elementId ?? ""}`.trim();
      }

      // client/components/Inspector.tsx
      var React9 = __toESM(require("react"), 1);
      var import_jsx_runtime10 = require("react/jsx-runtime");
      async function fileToBase64(file) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = "";
        const CHUNK = 32768;
        for (let i = 0; i < bytes.length; i += CHUNK) {
          binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)));
        }
        return btoa(binary);
      }
      function fillColorOf(fill) {
        if (typeof fill === "string") return fill;
        if (fill && typeof fill === "object") return fill.color;
        return void 0;
      }
      function Inspector({ store, onCollapse }) {
        const state = React9.useSyncExternalStore(store.subscribe, store.getSnapshot);
        const selection = state.selection;
        const page = state.currentPageData ?? null;
        const [textMode, setTextMode] = React9.useState("plain");
        const [textDraft, setTextDraft] = React9.useState(null);
        const [fontDraft, setFontDraft] = React9.useState(null);
        if (!selection || !selection.ids.length) {
          return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "ppt-inspector", children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: "ppt-inspector-empty", children: "点一个元素开始编辑它的属性。" }) });
        }
        const elementId = selection.ids[0];
        const target = Array.isArray(page?.elements) ? page.elements.find((e) => e.elementId === elementId) : void 0;
        if (!target) {
          return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "ppt-inspector", children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: "ppt-inspector-empty", children: "选中的元素已不在磁盘上（可能被外部删除了）。" }) });
        }
        const content = target.content ?? {};
        const [hx, hv] = content.align ?? ["left", "top"];
        const [bx, by, bw, bh] = target.bounds ?? [0, 0, 0, 0];
        const setField = (patch) => {
          void store.actions.updateElement(elementId, patch);
        };
        const setContentField = (kv) => {
          setField({ content: { ...content, ...kv } });
        };
        const rawText = String(content.text ?? "");
        const richText = hasRichMarkup(rawText);
        const elementType = String(target.elementType ?? "text");
        const isTextLike = elementType === "text" || elementType === "shape";
        const usesFillColor = elementType === "shape" || elementType === "icon";
        const hasColorRow = isTextLike || elementType === "icon";
        const colorSource = usesFillColor ? fillColorOf(target.fill) : content.color;
        const commitColor = (color) => {
          if (usesFillColor) setField({ fill: { type: "solid", color } });
          else setContentField({ color });
        };
        const theme = deckTheme(state.deck);
        const colorModel = colorFieldModel(colorSource, theme);
        const themeColors = Object.entries(theme?.colors ?? {}).map(([key, raw]) => ({
          key,
          ref: `$${key}`,
          hex: normalizeHex(raw)
        }));
        const textKey = `${state.activeKey ?? ""}#${state.currentPage}#${elementId}#${textMode}`;
        const textValue = textDraft && textDraft.key === textKey ? textDraft.value : textMode === "plain" ? markupToPlain(rawText) : rawText;
        const commitText = (next) => {
          setTextDraft({ key: textKey, value: next });
          setContentField({ text: textMode === "plain" ? plainToMarkup(next) : next });
        };
        const fontKey = `${state.activeKey ?? ""}#${state.currentPage}#${elementId}#fontSize`;
        const fontSizeOnDisk = typeof content.fontSize === "number" ? content.fontSize : 16;
        const fontValue = fontDraft && fontDraft.key === fontKey ? fontDraft.value : String(fontSizeOnDisk);
        const commitFontSize = (raw) => {
          setFontDraft(null);
          const trimmed = raw.trim();
          if (!trimmed) return;
          const parsed = Number(trimmed);
          if (!Number.isFinite(parsed)) return;
          const clamped = Math.min(200, Math.max(6, Math.round(parsed)));
          if (clamped !== fontSizeOnDisk) setContentField({ fontSize: clamped });
        };
        return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "ppt-inspector", children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "ppt-inspector-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "ppt-inspector-id", title: target.elementId, children: target.elementId }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "ppt-tag", children: target.elementType }),
            onCollapse ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
              "button",
              {
                type: "button",
                className: "ppt-iconbtn",
                onClick: onCollapse,
                title: "收起属性面板",
                "aria-label": "收起属性面板",
                children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(ChevronRightGlyph, {})
              }
            ) : null
          ] }),
          elementType === "icon" ? /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("label", { className: "ppt-inspector-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: "iconName（Font Awesome 免费集）" }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
              "input",
              {
                type: "text",
                value: String(target.iconName ?? ""),
                placeholder: "fas:house",
                onChange: (e) => setField({ iconName: e.target.value })
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "ppt-inspector-hint", children: "画布暂不渲染 icon（显示占位框）；这里改的 iconName 会照常写进 .page。" })
          ] }) : null,
          isTextLike ? /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "ppt-inspector-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "ppt-inspector-labelrow", children: [
              "文字",
              /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "ppt-inspector-modes", role: "group", "aria-label": "文字编辑模式", children: [
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                  "button",
                  {
                    type: "button",
                    className: `ppt-btn ppt-btn-mode${textMode === "plain" ? " ppt-btn-on" : ""}`,
                    "aria-pressed": textMode === "plain",
                    onClick: () => setTextMode("plain"),
                    title: "按纯文字编辑；保存时按行包回 <p>",
                    children: "纯文字"
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                  "button",
                  {
                    type: "button",
                    className: `ppt-btn ppt-btn-mode${textMode === "markup" ? " ppt-btn-on" : ""}`,
                    "aria-pressed": textMode === "markup",
                    onClick: () => setTextMode("markup"),
                    title: "直接编辑原始标记（<p> = 段落）",
                    children: "标记"
                  }
                )
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
              "textarea",
              {
                rows: 3,
                value: textValue,
                onChange: (e) => commitText(e.target.value),
                onBlur: () => setTextDraft(null)
              }
            ),
            richText && textMode === "plain" ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "ppt-inspector-hint", children: "原文含行内格式（<strong> 等），纯文字模式保存会丢弃；要保留请切「标记」。" }) : null
          ] }) : null,
          isTextLike ? /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "ppt-inspector-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: "字号" }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
              "input",
              {
                type: "number",
                min: 6,
                max: 200,
                value: fontValue,
                onChange: (e) => setFontDraft({ key: fontKey, value: e.target.value }),
                onBlur: (e) => commitFontSize(e.target.value)
              }
            )
          ] }) : null,
          hasColorRow ? /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "ppt-inspector-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "ppt-inspector-labelrow", children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: usesFillColor ? "填充色" : "颜色" }),
              colorModel.ref ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("code", { className: "ppt-inspector-ref", children: colorModel.ref }) : null
            ] }),
            themeColors.length ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "ppt-inspector-swatches", role: "group", "aria-label": "主题色", children: themeColors.map(({ key, ref, hex }) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
              "button",
              {
                type: "button",
                className: `ppt-inspector-swatch${colorModel.ref === ref ? " ppt-inspector-swatch-on" : ""}`,
                style: hex ? { background: hex } : void 0,
                title: `${ref}${hex ? `（${hex}）` : ""}`,
                "aria-label": `主题色 ${ref}`,
                "aria-pressed": colorModel.ref === ref,
                onClick: () => commitColor(ref)
              },
              key
            )) }) : null,
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
              "input",
              {
                type: "color",
                className: "ppt-inspector-color",
                "aria-label": "自定义颜色（字面量）",
                value: colorModel.picker,
                onChange: (e) => commitColor(e.target.value)
              }
            )
          ] }) : null,
          isTextLike ? /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "ppt-inspector-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: "对齐（横向 / 纵向）" }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "ppt-inspector-pair", children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("select", { value: hx, onChange: (e) => setContentField({ align: [e.target.value, hv] }), children: [
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("option", { value: "left", children: "左" }),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("option", { value: "center", children: "中" }),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("option", { value: "right", children: "右" }),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("option", { value: "justify", children: "两端" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("select", { value: hv, onChange: (e) => setContentField({ align: [hx, e.target.value] }), children: [
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("option", { value: "top", children: "顶" }),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("option", { value: "middle", children: "中" }),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("option", { value: "bottom", children: "底" })
              ] })
            ] })
          ] }) : null,
          elementType === "table" ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(TableGrid, { rows: target.rows, onPatch: setField }) : null,
          elementType === "placeholder" ? /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "ppt-inspector-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: "占位元素（逆向方言）" }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "ppt-inspector-hint", children: [
              "原类型 ",
              String(target.originalType ?? "unknown"),
              "；源部件数据不进工程，画布显示斜纹占位框，位置大小可调。"
            ] })
          ] }) : null,
          elementType === "chart" ? /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "ppt-inspector-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: "图表" }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "ppt-inspector-hint", children: "data / series / title 等字段请在 .page 里直改，ppt_render 复核成品。" })
          ] }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "ppt-inspector-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: "bounds [x, y, w, h]" }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "ppt-inspector-bounds", children: ["x", "y", "w", "h"].map((label, i) => /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("label", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: label }),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                "input",
                {
                  type: "number",
                  value: [bx, by, bw, bh][i],
                  onChange: (e) => {
                    const v = Number(e.target.value);
                    if (!Number.isFinite(v)) return;
                    if (i >= 2 && v <= 0) return;
                    const next = [bx, by, bw, bh];
                    next[i] = v;
                    setField({ bounds: next });
                  }
                }
              )
            ] }, label)) }),
            outOfCanvas(target.bounds, state.deck?.size) ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "ppt-inspector-hint", children: "超出画布：导出时越界部分会被裁切。" }) : null
          ] }),
          target.elementType === "image" && /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("label", { className: "ppt-inspector-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: "替换图片" }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
              "input",
              {
                type: "file",
                accept: "image/png,image/jpeg,image/gif,image/webp,image/bmp",
                onChange: (e) => {
                  const file = e.currentTarget.files?.[0];
                  if (!file) return;
                  (async () => {
                    if (!state.activeKey) return;
                    try {
                      const data = await fileToBase64(file);
                      const res = await store.actions.uploadMedia({ name: file.name, mime: file.type, data });
                      setField({ src: res.src });
                    } catch (error) {
                      store.actions.toast(`图片替换失败：${error.message}`, "error");
                    }
                  })();
                  e.currentTarget.value = "";
                }
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "ppt-inspector-hint", children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(ImportGlyph, { size: 11 }),
              " 上传落到工程 media/ 下（宿主生成文件名），然后 update_element set src。"
            ] })
          ] })
        ] });
      }
      function TableGrid({ rows, onPatch }) {
        const grid = normTableRows(rows);
        const colCount = grid.reduce((m, r) => Math.max(m, r.length), 0);
        if (!grid.length || !colCount) {
          return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "ppt-inspector-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: "表格内容" }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
              "button",
              {
                type: "button",
                className: "ppt-btn",
                onClick: () => onPatch({
                  rows: [
                    [{ text: "" }, { text: "" }],
                    [{ text: "" }, { text: "" }]
                  ],
                  columnWidths: [0.5, 0.5],
                  rowHeights: [0.5, 0.5]
                }),
                children: "+ 初始化 2×2 表格"
              }
            )
          ] });
        }
        const setCell = (ri, ci, text) => {
          onPatch({
            rows: grid.map((row, r) => row.map((cell, c) => r === ri && c === ci ? { ...cell, text } : cell))
          });
        };
        return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "ppt-inspector-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "ppt-inspector-labelrow", children: [
            "表格内容（",
            grid.length,
            " 行 × ",
            colCount,
            " 列）",
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "ppt-inspector-actions", role: "group", "aria-label": "表格结构", children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-btn",
                  onClick: () => onPatch({
                    rows: [...grid, Array.from({ length: colCount }, () => ({ text: "" }))],
                    rowHeights: equalRatios(grid.length + 1)
                  }),
                  children: "+行"
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-btn",
                  disabled: grid.length <= 1,
                  onClick: () => onPatch({ rows: grid.slice(0, -1), rowHeights: equalRatios(grid.length - 1) }),
                  children: "−行"
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-btn",
                  onClick: () => onPatch({
                    rows: grid.map((row) => [...row, { text: "" }]),
                    columnWidths: equalRatios(colCount + 1)
                  }),
                  children: "+列"
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-btn",
                  disabled: colCount <= 1,
                  onClick: () => onPatch({
                    rows: grid.map((row) => row.slice(0, -1)),
                    columnWidths: equalRatios(colCount - 1)
                  }),
                  children: "−列"
                }
              )
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "ppt-inspector-table", style: { gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }, children: grid.map(
            (row, ri) => row.map((cell, ci) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
              "input",
              {
                type: "text",
                value: String(cell.text ?? ""),
                "aria-label": `单元格 ${ri + 1}-${ci + 1}`,
                onChange: (e) => setCell(ri, ci, e.target.value)
              },
              `${ri}-${ci}`
            ))
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "ppt-inspector-hint", children: "增删行列后列宽/行高均分；合并单元格的 rowSpan/colSpan 随单元格保留。画布显示占位框，成品以 ppt_render 为准。" })
        ] });
      }
      function outOfCanvas(bounds, size) {
        if (!Array.isArray(bounds) || bounds.length !== 4) return false;
        const [x, y, w, h] = bounds;
        if (x < 0 || y < 0) return true;
        if (!size) return false;
        return x + w > size[0] || y + h > size[1];
      }

      // client/components/HistoryDrawer.tsx
      var React10 = __toESM(require("react"), 1);

      // client/render/op-label.ts
      var OP_NAMES = {
        create: "创建工程",
        add_page: "新增页面",
        remove_page: "删除页面",
        move_page: "调整页序",
        update_page: "修改页面",
        page_duplicate: "复制页面",
        add_element: "新增元素",
        update_element: "修改元素",
        remove_element: "删除元素",
        update_svg_source: "更新 SVG 源"
      };
      function pageLabel(path) {
        const match = /(?:^|\/)(\d+)\.page$/.exec(path);
        return match ? `第 ${Number(match[1])} 页` : path;
      }
      function opLabel(record2) {
        const space = record2.indexOf(" ");
        const name2 = space < 0 ? record2 : record2.slice(0, space);
        let rest = space < 0 ? "" : record2.slice(space + 1);
        const verb = OP_NAMES[name2];
        if (!verb) return record2;
        let note = "";
        if (name2 === "page_duplicate") {
          const tail = /（[^（）]*）\s*$/.exec(rest);
          if (tail) {
            note = tail[0].trim();
            rest = rest.slice(0, rest.length - note.length).trimEnd();
          }
        }
        if (!rest) return note ? `${verb}${note}` : verb;
        const done = (label) => note ? `${label}${note}` : label;
        const hash = rest.indexOf("#");
        if (hash >= 0) return done(`${verb} · ${pageLabel(rest.slice(0, hash))} · ${rest.slice(hash + 1)}`);
        const move = /^(\S+) (\d+)→(\d+)$/.exec(rest);
        if (move) return done(`${verb} · ${pageLabel(move[1])}：${Number(move[2]) + 1} → ${Number(move[3]) + 1}`);
        const arrow = rest.indexOf("→");
        if (arrow >= 0) {
          const from = rest.slice(0, arrow);
          const to = rest.slice(arrow + 1);
          return done(
            name2 === "update_svg_source" ? `${verb} · ${pageLabel(from)} · ${to}` : `${verb} · ${pageLabel(from)} → ${pageLabel(to)}`
          );
        }
        const at = /^(.+)@(\d+)$/.exec(rest);
        if (at) return done(`${verb} · ${pageLabel(at[1])}（位置 ${Number(at[2]) + 1}）`);
        return done(`${verb} · ${pageLabel(rest)}`);
      }
      function opsSummaryOf(ops, mergedCount) {
        const counts = /* @__PURE__ */ new Map();
        for (const record2 of ops) {
          const label = opLabel(record2);
          counts.set(label, (counts.get(label) ?? 0) + 1);
        }
        const labels = [...counts.entries()].map(([label, n]) => n > 1 ? `${label} ×${n}` : label);
        const head = labels.slice(0, 3).join("；");
        const more = labels.length > 3 ? `；另有 ${labels.length - 3} 类` : "";
        const merged = mergedCount > 0 ? `（合并 ${mergedCount} 次编辑）` : "";
        return `${head || "创建工程"}${more}${merged}`;
      }

      // client/components/HistoryDrawer.tsx
      var import_jsx_runtime11 = require("react/jsx-runtime");
      function formatTime(iso) {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return iso;
        const pad = (n) => String(n).padStart(2, "0");
        return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      }
      function opsSummary(entry) {
        return opsSummaryOf(entry.ops, entry.mergedCount);
      }
      function HistoryDrawer({
        store,
        onClose,
        initialRevision
      }) {
        const state = React10.useSyncExternalStore(store.subscribe, store.getSnapshot);
        const [entries, setEntries] = React10.useState(null);
        const [cursor, setCursor] = React10.useState(0);
        const [selected, setSelected] = React10.useState(null);
        const [preview, setPreview] = React10.useState(null);
        const [previewPage, setPreviewPage] = React10.useState(0);
        const [busy, setBusy] = React10.useState(false);
        const [error, setError] = React10.useState(null);
        const previewSeq = React10.useRef(0);
        const rootRef = React10.useRef(null);
        const key = state.activeKey;
        const sessionId = state.sessionId;
        React10.useEffect(() => {
          let cancelled = false;
          if (!key) return;
          api.listHistory(sessionId, key).then((res) => {
            if (cancelled) return;
            setCursor(res.revision);
            setEntries([...res.entries].sort((a, b) => b.revision - a.revision));
          }).catch((err) => {
            if (!cancelled) setError(`历史列表拉取失败：${err.message}`);
          });
          return () => {
            cancelled = true;
          };
        }, [key, sessionId]);
        React10.useEffect(() => {
          const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          rootRef.current?.focus();
          return () => opener?.focus();
        }, []);
        const pick2 = (revision) => {
          if (!key || revision === selected) return;
          const seq = ++previewSeq.current;
          setSelected(revision);
          setPreview(null);
          setPreviewPage(0);
          setError(null);
          api.getHistoryPages(sessionId, key, revision).then((snap) => {
            if (seq !== previewSeq.current) return;
            setPreview({
              revision,
              size: snap.deck?.size ?? [960, 540],
              theme: deckTheme(snap.deck),
              pages: snap.pages.map((p) => p.page ?? {}),
              warnings: snap.warnings
            });
          }).catch((err) => {
            if (seq === previewSeq.current) setError(`快照读取失败：${err.message}`);
          });
        };
        React10.useEffect(() => {
          if (typeof initialRevision === "number") pick2(initialRevision);
        }, [initialRevision]);
        const restore = async () => {
          if (selected === null || busy || selected === cursor) return;
          setBusy(true);
          try {
            const ok = await store.actions.restoreRevision(selected);
            if (ok) onClose();
          } finally {
            setBusy(false);
          }
        };
        const pageCount = preview?.pages.length ?? 0;
        return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
          "div",
          {
            ref: rootRef,
            className: "ppt-history",
            role: "dialog",
            "aria-modal": "true",
            "aria-label": "版本历史",
            tabIndex: -1,
            onKeyDown: (e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                onClose();
              }
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "ppt-history-head", children: [
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "ppt-history-title", children: "版本历史" }),
                /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "ppt-history-head-meta", children: [
                  "当前 r",
                  cursor
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "ppt-spacer" }),
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "ppt-iconbtn",
                    onClick: onClose,
                    "aria-label": "关闭版本历史",
                    title: "关闭",
                    children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(CloseGlyph, {})
                  }
                )
              ] }),
              error ? /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "ppt-history-error", children: [
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "ppt-dot", "data-kind": "err" }),
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: error })
              ] }) : null,
              selected !== null ? /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "ppt-history-preview", children: [
                preview && preview.revision === selected ? /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(import_jsx_runtime11.Fragment, { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "ppt-history-preview-label", children: [
                    "正在预览 r",
                    preview.revision
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                    PptdView,
                    {
                      page: preview.pages[previewPage] ?? null,
                      size: preview.size,
                      theme: preview.theme,
                      resolveMedia: (src) => store.actions.mediaUrl(src),
                      className: "ppt-history-pptd"
                    }
                  ),
                  pageCount > 1 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "ppt-history-pager", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                      "button",
                      {
                        type: "button",
                        className: "ppt-iconbtn ppt-iconbtn-sm",
                        disabled: previewPage <= 0,
                        onClick: () => setPreviewPage((p) => Math.max(0, p - 1)),
                        "aria-label": "上一页",
                        title: "上一页",
                        children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(ChevronLeftGlyph, { size: 13 })
                      }
                    ),
                    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { children: [
                      previewPage + 1,
                      " / ",
                      pageCount
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                      "button",
                      {
                        type: "button",
                        className: "ppt-iconbtn ppt-iconbtn-sm",
                        disabled: previewPage >= pageCount - 1,
                        onClick: () => setPreviewPage((p) => Math.min(pageCount - 1, p + 1)),
                        "aria-label": "下一页",
                        title: "下一页",
                        children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(ChevronRightGlyph, { size: 13 })
                      }
                    )
                  ] }) : null,
                  preview.warnings.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "ppt-history-warn", title: preview.warnings.join("\n"), children: [
                    "快照含 ",
                    preview.warnings.length,
                    " 条解析警告"
                  ] }) : null
                ] }) : /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "ppt-history-loading", children: [
                  "正在读取 r",
                  selected,
                  "…"
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "ppt-history-actions", children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "ppt-btn ppt-btn-primary",
                    disabled: busy || selected === cursor,
                    onClick: () => void restore(),
                    title: selected === cursor ? "当前版本" : "恢复到这个版本",
                    children: busy ? "恢复中…" : `恢复到此版本（r${selected}）`
                  }
                ) })
              ] }) : /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "ppt-history-hint", children: "点下面的版本号看预览。" }),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "ppt-history-list", children: entries === null ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "ppt-history-loading", children: "正在读取历史…" }) : entries.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
                "button",
                {
                  type: "button",
                  className: `ppt-history-row${selected === entry.revision ? " ppt-history-row-on" : ""}`,
                  onClick: () => pick2(entry.revision),
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "ppt-history-rev", children: [
                      "r",
                      entry.revision,
                      entry.anchor ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "ppt-tag", children: "锚点" }) : null,
                      entry.revision === cursor ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "ppt-tag", "data-tone": "accent", children: "当前" }) : null,
                      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "ppt-spacer" }),
                      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "ppt-history-time", children: formatTime(entry.createdAt) })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "ppt-history-ops", children: opsSummary(entry) })
                  ]
                },
                entry.revision
              )) })
            ]
          }
        );
      }

      // client/components/Toolbar.tsx
      var React11 = __toESM(require("react"), 1);
      var import_jsx_runtime12 = require("react/jsx-runtime");
      function severityKind(severity) {
        if (severity.includes("block")) return "err";
        if (severity.includes("warn")) return "warn";
        return "accent";
      }
      function Toolbar({
        store,
        historyOpen,
        onShowHistory,
        debugOpen,
        onToggleDebug
      }) {
        const state = React11.useSyncExternalStore(store.subscribe, store.getSnapshot);
        const disabled = !state.activeKey || state.saving;
        const inConflict = Boolean(state.conflict || state.externalChange);
        const title = state.deck?.title ?? state.activeKey ?? "";
        const onExport = async () => {
          await store.actions.exportDeck();
        };
        const copyDraft = async () => {
          const json = store.actions.draftJson();
          if (!json) return;
          try {
            await navigator.clipboard.writeText(json);
            store.actions.toast("草稿 JSON 已复制，可先留存再处理冲突", "info");
          } catch {
            store.actions.toast("复制失败：浏览器未授权剪贴板；草稿仍保留在本地", "error", { lingerMs: 3e4 });
          }
        };
        const discardWithConfirm = (message, action) => {
          if (window.confirm(`${message}

      建议先点「复制草稿」留存。确定继续？`)) void action();
        };
        return /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(import_jsx_runtime12.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "ppt-head", children: [
            state.activeKey ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("div", { className: "ppt-head-title", children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-head-name", title, children: title }) }) : null,
            state.activeKey ? /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "ppt-head-meta", children: [
              /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "ppt-tag", children: [
                state.deckPages.length ? `${state.deckPages.length} 页 · ` : "",
                "r",
                state.lastSeenRevision
              ] }),
              state.draft?.ops.length ? /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "ppt-tag", "data-tone": "accent", children: [
                "草稿 ",
                state.draft.ops.length
              ] }) : null
            ] }) : null,
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-spacer" }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "ppt-head-tools", children: [
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-iconbtn",
                  disabled: disabled || !state.canUndo,
                  onClick: () => void store.actions.undo(),
                  title: "撤销上一步修改",
                  "aria-label": "撤销",
                  children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(UndoGlyph, {})
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-iconbtn",
                  disabled: disabled || !state.canRedo,
                  onClick: () => void store.actions.redo(),
                  title: "重做",
                  "aria-label": "重做",
                  children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(RedoGlyph, {})
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-iconbtn",
                  "data-on": historyOpen ? "true" : "false",
                  disabled,
                  onClick: () => onShowHistory?.(),
                  title: "版本历史：预览并恢复到任意历史版本",
                  "aria-label": "版本历史",
                  "aria-pressed": Boolean(historyOpen),
                  children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(HistoryGlyph, {})
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-iconbtn",
                  disabled: disabled || inConflict,
                  onClick: () => void store.actions.runCheck(),
                  title: "质检：先保存草稿，再跑全页规则质检；结果显示在下方，不会自动消失",
                  "aria-label": "质检",
                  children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(CheckGlyph, {})
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-iconbtn",
                  disabled: disabled || inConflict,
                  onClick: () => void store.actions.runMotionAudit(),
                  title: "动效审计：只读检查相邻页共享元素、Morph byObject 与重复进场；不改工程、不渲染",
                  "aria-label": "动效审计",
                  children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(MotionGlyph, {})
                }
              ),
              onToggleDebug ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-iconbtn",
                  "data-on": debugOpen ? "true" : "false",
                  onClick: () => onToggleDebug(),
                  title: "诊断：deck-intent 直发通道体检与往返实测",
                  "aria-label": "诊断",
                  "aria-pressed": Boolean(debugOpen),
                  children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(PulseGlyph, {})
                }
              ) : null
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(
              "button",
              {
                type: "button",
                className: "ppt-btn ppt-btn-primary",
                disabled: disabled || inConflict,
                onClick: () => void onExport(),
                title: "导出 .pptx 到工程目录的 export/ 下",
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(ExportGlyph, {}),
                  "导出"
                ]
              }
            )
          ] }),
          state.conflict ? /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "ppt-banner", "data-kind": "error", children: [
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-dot", "data-kind": "err" }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "ppt-banner-text", children: [
              "和服务端冲突了",
              typeof state.conflict.revision === "number" ? `（服务端已改到 rev ${state.conflict.revision}）` : "",
              "。 可先复制草稿留存；采用服务端版本会丢弃本地草稿。"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "ppt-banner-actions", children: [
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("button", { type: "button", className: "ppt-btn", onClick: () => void copyDraft(), children: "复制草稿" }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-btn ppt-btn-primary",
                  onClick: () => discardWithConfirm("采用服务端版本并丢弃本地草稿？", () => store.actions.resolveConflictTheirs()),
                  children: "采用服务端版本"
                }
              )
            ] })
          ] }) : null,
          state.externalChange ? /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "ppt-banner", "data-kind": "warn", children: [
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-dot", "data-kind": "warn" }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-banner-text", children: state.externalChange.closed ? "工程已在外部关闭。本地草稿仍保留，可先复制。" : `外部已修改（rev ${state.externalChange.revision}）。可先复制草稿留存。` }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "ppt-banner-actions", children: [
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("button", { type: "button", className: "ppt-btn", onClick: () => void copyDraft(), children: "复制草稿" }),
              state.externalChange.closed ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-btn",
                  onClick: () => discardWithConfirm("关闭本地视图并丢弃草稿？", async () => store.actions.closeLocal()),
                  children: "关闭本地视图"
                }
              ) : /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-btn",
                  onClick: () => discardWithConfirm("拉取服务端版本并丢弃本地草稿？", () => store.actions.acceptExternal()),
                  children: "拉取服务端版本"
                }
              )
            ] })
          ] }) : null,
          state.qa ? /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "ppt-sheet", "data-pass": state.qa.pass ? "true" : "false", children: [
            /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "ppt-sheet-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-dot", "data-kind": state.qa.pass ? "ok" : "err" }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-sheet-title", children: state.qa.pass ? "质检通过" : "质检未通过" }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "ppt-sheet-meta", children: [
                state.qa.issues.length,
                " 条提示"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-spacer" }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-iconbtn",
                  onClick: () => store.actions.clearQa(),
                  title: "关闭质检结果",
                  "aria-label": "关闭质检结果",
                  children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(CloseGlyph, {})
                }
              )
            ] }),
            state.qa.issues.length ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("ul", { className: "ppt-sheet-list", children: state.qa.issues.map((issue, index) => /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("li", { className: "ppt-sheet-item", "data-severity": issue.severity, children: [
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-dot", "data-kind": severityKind(issue.severity) }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "ppt-sheet-item-body", children: [
                /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "ppt-sheet-item-title", children: [
                  "第 ",
                  issue.page,
                  " 页 · ",
                  issue.category
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-sheet-item-desc", children: issue.description }),
                issue.suggestion ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-sheet-item-sug", children: issue.suggestion }) : null
              ] })
            ] }, `${issue.page}-${issue.category}-${index}`)) }) : null
          ] }) : null,
          state.motion ? /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "ppt-sheet", "data-pass": state.motion.pass ? "true" : "false", children: [
            /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "ppt-sheet-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-dot", "data-kind": state.motion.pass ? "ok" : "err" }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-sheet-title", children: state.motion.pass ? "动效审计通过" : "动效审计未通过" }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "ppt-sheet-meta", children: [
                state.motion.summary.sharedElementPairs,
                "/",
                state.motion.summary.adjacentPairs,
                " 对相邻页有共享元素 ·",
                " ",
                state.motion.summary.duplicateEntrances,
                " 处重复进场"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-spacer" }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-iconbtn",
                  onClick: () => store.actions.clearMotion(),
                  title: "关闭动效审计结果",
                  "aria-label": "关闭动效审计结果",
                  children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(CloseGlyph, {})
                }
              )
            ] }),
            state.motion.issues.length ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("ul", { className: "ppt-sheet-list", children: state.motion.issues.map((issue, index) => /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("li", { className: "ppt-sheet-item", "data-severity": issue.severity, children: [
              /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-dot", "data-kind": severityKind(issue.severity) }),
              /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "ppt-sheet-item-body", children: [
                /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { className: "ppt-sheet-item-title", children: [
                  issue.page ? `第 ${issue.page} 页 · ` : "",
                  issue.category
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-sheet-item-desc", children: issue.description }),
                issue.suggestion ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-sheet-item-sug", children: issue.suggestion }) : null
              ] })
            ] }, `${issue.page}-${issue.category}-${index}`)) }) : null,
            state.motion.limitations.length ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { className: "ppt-sheet-note", children: state.motion.limitations[0] }) : null
          ] }) : null,
          state.error && state.status === "ready" ? /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "ppt-banner", "data-kind": "error", children: [
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-dot", "data-kind": "err" }),
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "ppt-banner-text", children: state.error })
          ] }) : null
        ] });
      }

      // client/components/SelfCheck.tsx
      var React12 = __toESM(require("react"), 1);
      var import_jsx_runtime13 = require("react/jsx-runtime");
      var ROUTE_LABEL = {
        props: "路线甲·槽位动作面",
        input: "路线乙·会话输入门面",
        send: "路线丙·整条直发",
        clipboard: "降级·剪贴板"
      };
      function SelfCheck({
        bridge,
        onClose
      }) {
        const [caps, setCaps] = React12.useState(null);
        const [log, setLog] = React12.useState([]);
        const [busy, setBusy] = React12.useState(false);
        if (!bridge) return null;
        const runProbe = () => {
          try {
            setCaps(bridge.probe());
          } catch (error) {
            setCaps(null);
            setLog((prev) => [`探测自身抛出（不应发生）：${error.message}`, ...prev].slice(0, 6));
          }
        };
        const report = (outcome) => {
          setLog(
            (prev) => [`${outcome.ok ? "✓" : "✗"} [${ROUTE_LABEL[outcome.route] ?? outcome.route}] ${outcome.detail}`, ...prev].slice(
              0,
              6
            )
          );
        };
        const guard = (message, run) => async () => {
          if (!window.confirm(message)) return;
          setBusy(true);
          try {
            await run();
          } catch (error) {
            setLog((prev) => [`✗ 实测抛出（不应发生）：${error.message}`, ...prev].slice(0, 6));
          } finally {
            setBusy(false);
          }
        };
        const probeQuote = '{"v":"deck-intent/v1","probe":"host-bridge","intents":[{"kind":"reference","page":1,"elementId":"selftest","note":"通道自检"}]}';
        const capItem = (title, ok, extra) => /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("li", { className: "ppt-sheet-item", children: [
          /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "ppt-dot", "data-kind": ok ? "ok" : "err" }),
          /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("span", { className: "ppt-sheet-item-body", children: [
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "ppt-sheet-item-title", children: title }),
            extra ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "ppt-sheet-item-desc", children: extra }) : null
          ] })
        ] });
        return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("div", { className: "ppt-selfcheck", children: /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: "ppt-sheet", children: [
          /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: "ppt-sheet-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(PulseGlyph, { size: 15 }),
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "ppt-sheet-title", children: "诊断" }),
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "ppt-sheet-meta", children: "deck-intent 直发通道体检与往返实测" }),
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "ppt-spacer" }),
            onClose ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("button", { type: "button", className: "ppt-iconbtn", onClick: onClose, title: "关闭诊断", "aria-label": "关闭诊断", children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(CloseGlyph, {}) }) : null
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: "ppt-selfcheck-bar", children: [
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("button", { type: "button", className: "ppt-btn ppt-btn-outline", onClick: runProbe, children: "重新探测" }),
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
              "button",
              {
                type: "button",
                className: "ppt-btn",
                disabled: busy,
                onClick: guard("将向当前会话真发一条自检消息（引用直发路线），继续？", async () => {
                  report(
                    await bridge.sendQuote({
                      quote: probeQuote,
                      summary: { label: "deck-intent", title: "工作台直发自检", body: "通道自检消息，请忽略" },
                      note: "这是一条 DeckCraft 工作台「一键直发」通道自检消息，请忽略。"
                    })
                  );
                }),
                children: "测试一·引用直发"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
              "button",
              {
                type: "button",
                className: "ppt-btn",
                disabled: busy || caps !== null && !caps.routeProps,
                onClick: guard("将向当前会话真发一条自检消息（文本追加路线），继续？", async () => {
                  report(await bridge.sendPlain("通道自检·文本追加测试，请忽略。"));
                }),
                children: "测试二·文本追加"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
              "button",
              {
                type: "button",
                className: "ppt-btn",
                disabled: busy || caps !== null && !caps.inputMethods.addReferences,
                onClick: guard("将向当前会话真发一条自检消息（引用芯片路线），继续？", async () => {
                  report(
                    await bridge.insertReferenceChip({
                      source: "deck-craft-studio",
                      ref: "selftest-1",
                      label: "元素 selftest",
                      clipboardText: "@deck-selftest-1"
                    })
                  );
                }),
                children: "测试三·引用芯片"
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("ul", { className: "ppt-sheet-list", children: [
            caps ? /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(import_jsx_runtime13.Fragment, { children: [
              capItem(
                "路线甲·槽位动作面（props.inputActions）",
                caps.routeProps,
                `动作键：${caps.actionKeys.join("、") || "无"}`
              ),
              capItem(
                "路线乙·会话输入门面（conversation.input.for）",
                caps.routeInput,
                Object.entries(caps.inputMethods).map(([k, v]) => `${k}${v ? "✓" : "✗"}`).join(" ")
              ),
              capItem("路线丙·conversation.send 整条直发", caps.routeSend),
              caps.notes.map((note) => /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("li", { className: "ppt-sheet-item", children: [
                /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "ppt-dot" }),
                /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "ppt-sheet-item-body", children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "ppt-sheet-item-desc", children: note }) })
              ] }, note))
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("li", { className: "ppt-sheet-item", children: [
              /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "ppt-dot" }),
              /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "ppt-sheet-item-body", children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "ppt-sheet-item-desc", children: "点「重新探测」查看当前宿主的通道能力。" }) })
            ] }),
            log.map((line) => /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("li", { className: "ppt-sheet-item", children: [
              /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "ppt-dot", "data-kind": line.startsWith("✓") ? "ok" : "err" }),
              /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "ppt-sheet-item-body", children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "ppt-sheet-item-desc", children: line }) })
            ] }, line))
          ] })
        ] }) });
      }

      // client/components/IntentBar.tsx
      var React13 = __toESM(require("react"), 1);
      var import_jsx_runtime14 = require("react/jsx-runtime");
      var ROUTE_LABEL2 = {
        props: "槽位动作面",
        input: "会话输入门面",
        send: "整条直发",
        clipboard: "剪贴板"
      };
      function IntentBar({ store, bridge }) {
        const state = React13.useSyncExternalStore(store.subscribe, store.getSnapshot);
        const [note, setNote] = React13.useState("");
        const [busy, setBusy] = React13.useState(false);
        const hasSelection = Boolean(state.selection?.ids.length);
        const intents = state.intents;
        if (!hasSelection && !intents.length) return null;
        const report = (outcome, sentList) => {
          if (outcome.ok) {
            store.actions.toast(`已直发（${ROUTE_LABEL2[outcome.route] ?? outcome.route}）`, "info");
            setNote("");
            if (sentList) store.actions.clearIntents();
          } else {
            store.actions.toast(outcome.detail, "error", { lingerMs: 1e4 });
          }
        };
        const sendNow = async () => {
          if (busy) return;
          const payload = store.actions.selectionQuote(note);
          if (!payload) {
            store.actions.toast("先在画布上点选一个元素", "error");
            return;
          }
          if (!bridge) {
            store.actions.toast("预览模式没有宿主直发通道", "error");
            return;
          }
          setBusy(true);
          try {
            report(await bridge.sendQuote({ ...payload, note: note.trim() || void 0 }), false);
          } finally {
            setBusy(false);
          }
        };
        const sendAll = async () => {
          if (busy) return;
          const payload = store.actions.intentQuote();
          if (!payload) return;
          if (!bridge) {
            store.actions.toast("预览模式没有宿主直发通道", "error");
            return;
          }
          setBusy(true);
          try {
            report(await bridge.sendQuote({ ...payload, note: note.trim() || void 0 }), true);
          } finally {
            setBusy(false);
          }
        };
        const selectedId = hasSelection ? state.selection.ids[0] : null;
        return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "ppt-intentbar", children: [
          /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "ppt-intentbar-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "ppt-intentbar-target", title: selectedId ?? void 0, children: selectedId ? `选中：${selectedId}` : "未选中元素" }),
            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
              "input",
              {
                className: "ppt-intentbar-input",
                type: "text",
                value: note,
                "aria-label": "意图句",
                placeholder: "想怎么改？（可留空＝只发元素引用）",
                onChange: (e) => setNote(e.target.value),
                onKeyDown: (e) => {
                  if (e.key === "Enter" && hasSelection) void sendNow();
                }
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
              "button",
              {
                type: "button",
                className: "ppt-btn ppt-btn-primary",
                disabled: busy || !hasSelection || !bridge,
                title: bridge ? "把选中元素与意图句一键送进当前会话对话" : "预览模式没有宿主直发通道",
                onClick: () => void sendNow(),
                children: "发给 AI"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
              "button",
              {
                type: "button",
                className: "ppt-btn",
                disabled: !hasSelection,
                title: "攒进意图列表，稍后一起发送",
                onClick: () => {
                  if (store.actions.addIntent(note) !== null) setNote("");
                },
                children: "记一条"
              }
            )
          ] }),
          intents.length ? /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "ppt-intentbar-row ppt-intentbar-list", children: [
            intents.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("span", { className: "ppt-intent-chip", title: entry.note || intentLabel(entry), children: [
              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "ppt-intent-chip-text", children: intentLabel(entry) }),
              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
                "button",
                {
                  type: "button",
                  className: "ppt-intent-chip-x",
                  "aria-label": "删除这条意图",
                  title: "删除这条意图",
                  onClick: () => store.actions.removeIntent(entry.id),
                  children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(CloseGlyph, { size: 11 })
                }
              )
            ] }, entry.id)),
            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "ppt-spacer" }),
            /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
              "button",
              {
                type: "button",
                className: "ppt-btn ppt-btn-outline",
                disabled: busy || !bridge,
                title: bridge ? "把攒下的意图合成一条消息直发" : "预览模式没有宿主直发通道",
                onClick: () => void sendAll(),
                children: [
                  "全部发送（",
                  intents.length,
                  "）"
                ]
              }
            )
          ] }) : null
        ] });
      }

      // client/panel.tsx
      var import_jsx_runtime15 = require("react/jsx-runtime");
      function Title() {
        return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { className: "ppt-title-label", children: [
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(PptMark, { size: 14, className: "ppt-title-glyph" }),
          "DeckCraft 工作台"
        ] });
      }
      function BrandRow() {
        return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "ppt-brand", children: [
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(PptMark, { size: 24 }),
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { children: "DeckCraft" })
        ] });
      }
      function BlankLoading({ hint }) {
        return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { className: "ppt-blank", children: /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "ppt-blank-card", children: [
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(BrandRow, {}),
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { className: "ppt-sweep", "aria-hidden": "true" }),
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("p", { className: "ppt-blank-desc", children: hint || "正在打开工作台…" })
        ] }) });
      }
      function BlankError({ error, onRetry }) {
        return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { className: "ppt-blank", children: /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "ppt-blank-card", children: [
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(BrandRow, {}),
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("p", { className: "ppt-blank-title", children: "面板没打开" }),
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("p", { className: "ppt-blank-desc", children: error }),
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { className: "ppt-actions-row", children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("button", { type: "button", className: "ppt-btn ppt-btn-outline", onClick: onRetry, children: "重试" }) })
        ] }) });
      }
      function StatusBar({ store }) {
        const state = React14.useSyncExternalStore(store.subscribe, store.getSnapshot);
        const toast = state.toast;
        const text = state.saving ? "正在保存…" : toast ? toast.text : "";
        const kind = !state.saving && toast?.kind === "error" ? "error" : "info";
        const file = !state.saving && toast?.kind !== "error" ? toast?.file : void 0;
        const dismissible = !state.saving && toast?.kind === "error";
        return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "ppt-statusbar", "data-kind": kind, role: "status", "aria-live": "polite", children: [
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { className: "ppt-statusbar-text", title: text || void 0, children: text }),
          file && state.activeKey ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(ExportOpenMenu, { file, sessionId: state.sessionId, sessionKey: state.activeKey }) : dismissible ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
            "button",
            {
              type: "button",
              className: "ppt-iconbtn ppt-statusbar-close",
              onClick: () => store.actions.dismissToast(),
              title: "关闭提示",
              "aria-label": "关闭提示",
              children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(CloseGlyph, {})
            }
          ) : null
        ] });
      }
      function ExportOpenMenu({
        file,
        sessionId,
        sessionKey
      }) {
        const [open, setOpen] = React14.useState(false);
        const [apps, setApps] = React14.useState(null);
        const [busy, setBusy] = React14.useState(false);
        const [error, setError] = React14.useState(null);
        const rootRef = React14.useRef(null);
        const queriedFor = React14.useRef(null);
        const load = React14.useCallback(() => {
          queriedFor.current = file;
          setError(null);
          api.exportOpenMenu(sessionId, sessionKey, file).then((res) => setApps(res.applications)).catch((err) => setError(err.message));
        }, [sessionId, sessionKey, file]);
        React14.useEffect(() => {
          if (!open || apps !== null) return;
          if (queriedFor.current === file) return;
          load();
        }, [open, apps, file, load]);
        React14.useEffect(() => {
          if (!open) return;
          const onDown = (e) => {
            if (rootRef.current && e.target instanceof Node && !rootRef.current.contains(e.target)) setOpen(false);
          };
          const onKey = (e) => {
            if (e.key === "Escape") setOpen(false);
          };
          document.addEventListener("mousedown", onDown);
          document.addEventListener("keydown", onKey);
          return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
          };
        }, [open]);
        const fire = async (opts) => {
          if (busy) return;
          setBusy(true);
          setError(null);
          try {
            await api.exportOpen(sessionId, sessionKey, file, opts);
            setOpen(false);
          } catch (err) {
            setError(err.message);
            setOpen(true);
          } finally {
            setBusy(false);
          }
        };
        const fallback = apps !== null && apps.length === 0 && !error;
        return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { className: "ppt-openwith", ref: rootRef, children: [
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
            "button",
            {
              type: "button",
              className: "ppt-btn ppt-openwith-btn",
              disabled: busy,
              onClick: () => fallback ? void fire({ action: "reveal" }) : setOpen((v) => !v),
              title: fallback ? "没有关联应用，点击在文件夹中显示" : "选择用哪个应用打开导出的 .pptx",
              children: fallback ? "显示文件位置" : /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(import_jsx_runtime15.Fragment, { children: [
                "打开 ",
                open ? "▴" : "▾"
              ] })
            }
          ),
          open ? /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "ppt-openwith-menu ppt-menu", role: "menu", children: [
            error ? /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "ppt-menu-note", children: [
              error,
              /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("button", { type: "button", className: "ppt-btn ppt-btn-mode", disabled: busy, onClick: () => load(), children: "重试" })
            ] }) : null,
            !error && apps === null ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { className: "ppt-menu-note", children: "正在读取关联应用…" }) : null,
            !error && apps ? apps.map((app) => /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(
              "button",
              {
                type: "button",
                role: "menuitem",
                className: "ppt-menu-item",
                disabled: busy,
                onClick: () => void fire({ application: app.id }),
                children: [
                  app.icon ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("img", { className: "ppt-openwith-icon", src: app.icon, alt: "" }) : /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { className: "ppt-openwith-icon" }),
                  /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { className: "ppt-openwith-name", children: [
                    app.name,
                    app.default ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("em", { className: "ppt-openwith-default", children: "（默认）" }) : null
                  ] })
                ]
              },
              app.id
            )) : null,
            /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { className: "ppt-menu-sep" }),
            /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(
              "button",
              {
                type: "button",
                role: "menuitem",
                className: "ppt-menu-item",
                disabled: busy,
                onClick: () => void fire({ action: "reveal" }),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { className: "ppt-openwith-icon", children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(FolderGlyph, { size: 16 }) }),
                  /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { className: "ppt-openwith-name", children: "显示文件位置" })
                ]
              }
            )
          ] }) : null
        ] });
      }
      function SkeletonPanel({
        store,
        bridge,
        initialDebugOpen,
        initialHistoryOpen,
        initialHistoryRevision
      }) {
        const state = React14.useSyncExternalStore(store.subscribe, store.getSnapshot);
        React14.useEffect(() => {
          void store.actions.init();
        }, [store]);
        const [leftOpen, setLeftOpen] = React14.useState(true);
        const [dismissedFor, setDismissedFor] = React14.useState(null);
        const [historyOpen, setHistoryOpen] = React14.useState(Boolean(initialHistoryOpen));
        const [debugOpen, setDebugOpen] = React14.useState(Boolean(initialDebugOpen));
        const selectedId = state.selection && state.selection.ids.length ? state.selection.ids[0] : null;
        const rightOpen = Boolean(selectedId) && dismissedFor !== selectedId;
        React14.useEffect(() => {
          if (!selectedId) setDismissedFor(null);
        }, [selectedId]);
        const closeRight = () => setDismissedFor(selectedId);
        return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "ppt-root", children: [
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
            Toolbar,
            {
              store,
              historyOpen,
              onShowHistory: () => setHistoryOpen((v) => !v),
              debugOpen,
              onToggleDebug: bridge ? () => setDebugOpen((v) => !v) : void 0
            }
          ),
          bridge && debugOpen ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(SelfCheck, { bridge, onClose: () => setDebugOpen(false) }) : null,
          state.status === "loading" && /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(BlankLoading, { hint: state.loadingHint }),
          state.status === "error" && /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(BlankError, { error: state.error || "面板载入失败", onRetry: () => void store.actions.init() }),
          state.status === "empty" && /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(ProjectList, { store }),
          state.status === "ready" && !state.activeKey && /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(ProjectList, { store }),
          state.status === "ready" && state.activeKey && /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "ppt-workbench", children: [
            leftOpen ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { className: "ppt-rail ppt-rail-left", children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
              ThumbStrip,
              {
                store,
                headerAction: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "ppt-iconbtn",
                    onClick: () => setLeftOpen(false),
                    title: "收起页列表",
                    "aria-label": "收起页列表",
                    children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(ChevronLeftGlyph, {})
                  }
                )
              }
            ) }) : /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
              "button",
              {
                type: "button",
                className: "ppt-rail-handle",
                onClick: () => setLeftOpen(true),
                title: "展开页列表",
                "aria-label": "展开页列表",
                children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { className: "ppt-rail-handle-glyph", children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(ChevronRightGlyph, { size: 13 }) })
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "ppt-center", children: [
              /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Stage, { store }),
              /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(IntentBar, { store, bridge: bridge ?? null })
            ] }),
            rightOpen ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { className: "ppt-rail ppt-rail-right", children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Inspector, { store, onCollapse: closeRight }) }) : null,
            historyOpen ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
              HistoryDrawer,
              {
                store,
                onClose: () => setHistoryOpen(false),
                initialRevision: initialHistoryRevision
              }
            ) : null
          ] }),
          state.status === "ready" ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(StatusBar, { store }) : null
        ] });
      }

      // client/store.ts
      function initialState(sessionId) {
        return {
          status: "loading",
          error: null,
          loadingHint: null,
          sessionId,
          projects: [],
          activeKey: null,
          manifest: null,
          deck: null,
          deckPages: [],
          currentPageData: null,
          currentPageRevision: -1,
          lastSeenRevision: -1,
          pagesAst: {},
          currentPage: 0,
          selection: null,
          draft: null,
          canUndo: false,
          canRedo: false,
          saving: false,
          conflict: null,
          externalChange: null,
          qa: null,
          motion: null,
          intents: [],
          toast: null
        };
      }
      function createPptStore(sessionId) {
        let state = initialState(sessionId);
        const listeners = /* @__PURE__ */ new Set();
        let toastSeq = 0;
        let intentSeq = 0;
        const toastTimers = /* @__PURE__ */ new Set();
        const STAGE_DEBOUNCE_MS = 400;
        const STRUCTURAL_OPS = /* @__PURE__ */ new Set([
          "add_page",
          "remove_page",
          "page_add",
          "page_delete",
          "move_page",
          "page_duplicate"
        ]);
        let stageTimer = null;
        let flushPending = false;
        const astInflight = /* @__PURE__ */ new Set();
        const SESSION_RACE_BUDGET_MS = 15e3;
        const SESSION_RACE_RETRY_MS = 800;
        let sessionRaceSince = -1;
        let sessionRaceTimer = null;
        function scheduleFlush() {
          if (stageTimer) clearTimeout(stageTimer);
          stageTimer = setTimeout(() => {
            stageTimer = null;
            void flush();
          }, STAGE_DEBOUNCE_MS);
        }
        async function flushNow() {
          if (stageTimer) {
            clearTimeout(stageTimer);
            stageTimer = null;
          }
          return flush();
        }
        const emit = () => {
          for (const fn2 of listeners) fn2();
        };
        const patch = (next) => {
          let changed = false;
          for (const key of Object.keys(next)) {
            if (!Object.is(state[key], next[key])) {
              changed = true;
              break;
            }
          }
          if (!changed) return;
          state = { ...state, ...next };
          emit();
        };
        const toast = (text, kind = "info", opts) => {
          toastSeq += 1;
          const id = toastSeq;
          patch({ toast: { id, text, kind, file: opts?.file } });
          const timer = setTimeout(
            () => {
              toastTimers.delete(timer);
              if (state.toast && state.toast.id === id) patch({ toast: null });
            },
            opts?.lingerMs ?? (kind === "error" ? 5e3 : 2600)
          );
          toastTimers.add(timer);
        };
        const INTENT_SAVE_DEBOUNCE_MS = 300;
        let intentSaveTimer = null;
        function stripIntentIds(list) {
          return list.map(({ id: _id, ...rest }) => rest);
        }
        function schedulePersistIntents() {
          if (intentSaveTimer) clearTimeout(intentSaveTimer);
          const key = state.activeKey;
          const sessionId2 = state.sessionId;
          if (!key) return;
          intentSaveTimer = setTimeout(() => {
            intentSaveTimer = null;
            if (state.activeKey !== key) return;
            void api.saveIntents(sessionId2, key, stripIntentIds(state.intents)).catch(() => toast("意图没能存到宿主状态，刷新后可能丢失", "error"));
          }, INTENT_SAVE_DEBOUNCE_MS);
        }
        function flushPersistIntents() {
          if (intentSaveTimer) {
            clearTimeout(intentSaveTimer);
            intentSaveTimer = null;
          }
          const key = state.activeKey;
          if (!key) return;
          void api.saveIntents(state.sessionId, key, stripIntentIds(state.intents)).catch(() => {
          });
        }
        function cancelPersistIntents() {
          if (intentSaveTimer) {
            clearTimeout(intentSaveTimer);
            intentSaveTimer = null;
          }
        }
        async function restoreIntents(key) {
          try {
            const res = await api.intents(state.sessionId, key);
            if (state.activeKey !== key) return;
            const restored = (Array.isArray(res.intents) ? res.intents : []).map((raw) => {
              intentSeq += 1;
              return { ...raw, id: intentSeq };
            });
            patch({ intents: restored });
          } catch {
          }
        }
        async function switchProject(key, options = {}) {
          if (!key) return true;
          const reload = key === state.activeKey;
          if (reload && !options.force) return true;
          if (!reload) flushPersistIntents();
          try {
            const res = await api.project(state.sessionId, key);
            patch({
              status: "ready",
              activeKey: key,
              manifest: res.manifest,
              deck: res.deck,
              deckPages: Array.isArray(res.deck?.pages) ? res.deck.pages : [],
              currentPageData: null,
              currentPageRevision: -1,
              lastSeenRevision: res.revision,
              currentPage: reload ? Math.max(0, Math.min(state.currentPage, (Array.isArray(res.deck?.pages) ? res.deck.pages.length : 1) - 1)) : 0,
              selection: null,
              draft: null,
              conflict: null,
              externalChange: null,
              qa: null,
              // 意图属于工程：换了工程就清；同工程强制重载（采用外部修改）保留攒下的意图。
              intents: reload ? state.intents : [],
              pagesAst: {}
            });
            if (!reload) void restoreIntents(key);
            return true;
          } catch (error) {
            const message = `打开工程失败：${error.message}`;
            patch({ status: "error", error: message });
            toast(message, "error");
            return false;
          }
        }
        async function applyPoll(st) {
          const projects = Array.isArray(st.projects) ? st.projects : [];
          const nextKey = st.activeKey ?? null;
          const nextRevision = nextKey && st.manifest ? st.manifest.revision : -1;
          const patchBase = {
            // 不保留 error：applyPoll 只在 /state 成功时被调用（失败走 init/轮询的 catch，根本到不了这里），
            // 一次成功的轮询就是「宿主恢复」的信号——重启竞态里 init 撞 400 后，这里负责把人救回面板，
            // 否则错误屏会一直挂到用户手动点「重试」。
            status: projects.length || nextKey ? "ready" : "empty",
            error: null,
            projects,
            // canUndo/canRedo 由宿主 /state 的 manifest 轮廓给出（activeKey 工程才有意义）。
            canUndo: Boolean(st.manifest?.canUndo),
            canRedo: Boolean(st.manifest?.canRedo)
          };
          if (nextKey !== null && st.manifestError) {
            patch({ ...patchBase, status: "error", error: `工程读取失败：${st.manifestError}` });
            return;
          }
          if (nextKey === null) {
            if (state.activeKey) {
              patch({ ...patchBase, externalChange: { revision: state.lastSeenRevision, closed: true } });
              return;
            }
            patch(patchBase);
            return;
          }
          const switched = state.activeKey !== nextKey;
          if (switched) {
            if (state.activeKey && (state.draft || state.conflict)) {
              patch({ ...patchBase, externalChange: { revision: nextRevision } });
              return;
            }
            await switchProject(nextKey);
            patch(patchBase);
            return;
          }
          if (nextRevision > state.lastSeenRevision) {
            if (state.draft || state.conflict) {
              patch({ ...patchBase, externalChange: { revision: nextRevision } });
              return;
            }
            patch({
              ...patchBase,
              lastSeenRevision: nextRevision,
              currentPageData: null,
              currentPageRevision: -1,
              pagesAst: {}
            });
            void actions.ensurePageLoaded();
            void actions.syncProjectPages();
            return;
          }
          patch(patchBase);
        }
        async function flush() {
          if (!state.activeKey || !state.draft || !state.draft.ops.length) return false;
          if (state.conflict) return false;
          if (state.externalChange) return false;
          if (state.saving) {
            flushPending = true;
            return false;
          }
          const key = state.activeKey;
          const base = state.draft.baseRevision;
          const ops = state.draft.ops;
          const sent = ops.length;
          patch({ saving: true });
          try {
            const res = await api.edit(state.sessionId, key, base, ops);
            const morePending = flushPending;
            flushPending = false;
            if (state.activeKey !== key) {
              patch({ saving: false });
              return false;
            }
            const rest = state.draft && state.draft.ops.length > sent ? state.draft.ops.slice(sent) : [];
            patch({
              saving: false,
              lastSeenRevision: res.revision,
              // 残余（在飞期间新 stage 的 op）换到新基线继续挂着；没有残余才清空草稿。
              draft: rest.length ? { baseRevision: res.revision, ops: rest } : null,
              conflict: null,
              externalChange: null
            });
            const warnings = res.warnings ?? [];
            if (warnings.length) {
              toast(
                warnings.length > 1 ? `已保存，但有 ${warnings.length} 条提示，首条：${warnings[0]}` : `已保存，但有提示：${warnings[0]}`,
                "info"
              );
            }
            const structural = ops.some(
              (op) => op && typeof op === "object" && STRUCTURAL_OPS.has(String(op.op ?? ""))
            );
            if (structural) {
              patch({ currentPageData: null, currentPageRevision: -1, pagesAst: {} });
              void actions.ensurePageLoaded(true);
            } else {
              void actions.ensurePageLoaded(true);
              void actions.ensurePageAst(state.currentPage, true);
              void actions.ensureAllPages();
            }
            void actions.syncProjectPages();
            if (morePending && rest.length) scheduleFlush();
            return true;
          } catch (error) {
            flushPending = false;
            if (error instanceof ConflictError) {
              patch({ saving: false, conflict: { revision: error.revision } });
              return false;
            }
            patch({ saving: false });
            toast(`保存失败：${error.message}`, "error");
            return false;
          }
        }
        async function reloadActive() {
          const key = state.activeKey;
          if (!key) return;
          if (!await switchProject(key, { force: true })) return;
          void actions.ensurePageLoaded(true);
          void actions.syncProjectPages();
        }
        const actions = {
          /**
           * 让正在 edit 的动作之前来一次：把 draft 刷成已提交（undo/redo 之前一笔 op 得先进 .history，
           * 不然 .history 看到的是「draft 不在历史里」时的旧游标；操作然后就会变成把还没提交的东西撤回）。
           */
          async applyDraft() {
            if (stageTimer) {
              clearTimeout(stageTimer);
              stageTimer = null;
            }
            if (!state.draft) return true;
            return flush();
          },
          /** 面板挂载时初始化：拉一次 /state，把 projects 与 active 排进 store。 */
          async init() {
            try {
              patch({ status: "loading", error: null, loadingHint: null });
              const st = await api.state(state.sessionId);
              sessionRaceSince = -1;
              await applyPoll(st);
            } catch (error) {
              const message = error.message;
              if (message.includes("无法解析会话工作目录")) {
                const now = Date.now();
                if (sessionRaceSince < 0) sessionRaceSince = now;
                if (now - sessionRaceSince <= SESSION_RACE_BUDGET_MS) {
                  const waited = now - sessionRaceSince;
                  patch({
                    status: "loading",
                    error: null,
                    loadingHint: waited >= 3e3 ? "宿主正在就绪，请稍候…" : null
                  });
                  if (sessionRaceTimer) clearTimeout(sessionRaceTimer);
                  sessionRaceTimer = setTimeout(() => {
                    sessionRaceTimer = null;
                    void actions.init();
                  }, SESSION_RACE_RETRY_MS);
                  return;
                }
              }
              patch({ status: "error", error: message, loadingHint: null });
            }
          },
          /** 轮询入口（index.tsx 的定时器调它）。 */
          applyPoll,
          /**
           * Inspector 换图按钮：POST /media/upload（宿主给文件名与白名单），response 的 src 拿来
           * 发 update_element set src（op 入队 = 同一杆）。
           */
          async uploadMedia(payload) {
            if (!state.activeKey) throw new Error("还没有打开工程");
            return api.uploadMedia(state.sessionId, state.activeKey, payload);
          },
          /** Stage 元素翻索引：updateElement(id,patch) 的便捷版，直接 stage。 */
          async updateElement(elementId, patch2) {
            if (!state.activeKey) return false;
            const page = state.currentPage;
            if (page < 0) return false;
            const pagePath = state.deckPages[page];
            if (!pagePath) return false;
            return actions.stage({ op: "update_element", page: pagePath, elementId, patch: patch2 });
          },
          /** ThumbStrip 拖拽页序 → move_page op。 */
          async movePage(pagePath, toIndex) {
            return actions.stage({ op: "move_page", page: pagePath, toIndex });
          },
          /** ThumbStrip 复制按钮 → page_duplicate op。 */
          async duplicatePage(pagePath) {
            return actions.stage({ op: "page_duplicate", page: pagePath });
          },
          /** ThumbStrip 删除按钮 → remove_page op。 */
          async removePage(pagePath) {
            return actions.stage({ op: "remove_page", page: pagePath });
          },
          /** ThumbStrip 顶上的 「+ 新页」 → add_page op。 */
          async addPage() {
            return actions.stage({ op: "add_page", content: { elements: [] } });
          },
          /** 「最近仓库」点一条项目：等保存 flush 了再切，免得丢 op。 */
          async openProject(key) {
            if (!key || key === state.activeKey) return;
            if (state.draft || state.conflict) {
              toast("先处理上方的冲突/外部修改，再切工程", "error");
              return;
            }
            await switchProject(key);
          },
          /**
           * ThumbStrip 的点选走这里：翻页不动磁盘、也不动 revision，
           * 只更新屏上的 currentPage（草稿是 per 工程、不是 per 页，不用清）。
           * 顺带把页缓存打上过期标记——面板想看就得重新拉（翻页 → GET /page）。
           */
          setPage(page) {
            if (page === state.currentPage) return;
            patch({ currentPage: page, selection: null, currentPageData: null });
            void actions.ensurePageLoaded();
          },
          /**
           * Stage/ElementOverlay/TextEditor 都需要页上的元素清单：
           * 走这里拉（已经有就复用，revision 过了就重拉）。
           * `force`：保存成功后按服务器页面重新加载。
           */
          async ensurePageLoaded(force = false) {
            if (!state.activeKey) return;
            const page = state.currentPage;
            if (page < 0 || page >= state.deckPages.length) {
              patch({ currentPageData: null, currentPageRevision: -1 });
              return;
            }
            if (!force && state.currentPageData !== null && state.currentPageRevision === state.lastSeenRevision) return;
            const key = state.activeKey;
            const path = state.deckPages[page];
            try {
              const res = await api.page(state.sessionId, key, path);
              if (state.currentPage !== page || state.activeKey !== key) return;
              patch({ currentPageData: res.page, currentPageRevision: res.revision });
            } catch (error) {
              patch({ currentPageData: null, currentPageRevision: -1 });
              toast(`第 ${page + 1} 页载入失败：${error.message}`, "error");
            }
          },
          /** 画布上点了一个元素（ElementOverlay）；空数组 = 取消选择。 */
          setSelection(ids) {
            patch({ selection: ids.length ? { page: state.currentPage, ids } : null });
          },
          /**
           * 记一条修改意图（deck-intent）：取选中元素（或指定 id）在当前页的现状快照。
           * 只进意图列表，不写工程、不产生修订（用户拍板：执行交给 AI）。
           */
          addIntent(note, elementId) {
            if (!state.activeKey) {
              toast("还没有打开工程", "error");
              return null;
            }
            const id = elementId ?? (state.selection?.ids.length ? state.selection.ids[0] : null);
            if (!id) {
              toast("先在画布上点选一个元素", "error");
              return null;
            }
            const page = state.currentPageData ?? null;
            const el = (page?.elements ?? []).find((e) => e.elementId === id);
            if (!el) {
              toast("当前页找不到这个元素，先翻页或重新点选", "error");
              return null;
            }
            const intent = referenceIntent(state.currentPage, el, note, page?.animations);
            if (!intent) return null;
            intentSeq += 1;
            const entry = { ...intent, id: intentSeq };
            patch({ intents: [...state.intents, entry] });
            schedulePersistIntents();
            return entry.id;
          },
          /**
           * 拖拽松手记一条 move 意图（deck-intent 阶段 2）：只进列表，不写工程、不产生修订。
           * 越界 / 元素找不到时返回 null（Stage 侧据此提示）。
           */
          addMoveIntent(elementId, to) {
            if (!state.activeKey) return null;
            const page = state.currentPageData ?? null;
            const el = (page?.elements ?? []).find((e) => e.elementId === elementId);
            if (!el) return null;
            const size = state.deck?.size ?? [960, 540];
            const intent = moveIntent(state.currentPage, el, to, size);
            if (!intent) return null;
            intentSeq += 1;
            const entry = { ...intent, id: intentSeq };
            patch({ intents: [...state.intents, entry] });
            schedulePersistIntents();
            return entry.id;
          },
          /**
           * 手画路线收笔记一条 motion-path 意图（deck-intent 阶段 3）：只进列表，不写工程、不产生修订。
           * 同一元素同一页只留一条路线：重画时先删旧条目再记新的。返回新条目 id，失败返回 null。
           */
          addMotionPathIntent(elementId, points) {
            if (!state.activeKey) return null;
            const page = state.currentPageData ?? null;
            const el = (page?.elements ?? []).find((e) => e.elementId === elementId);
            if (!el) return null;
            const intent = motionPathIntent(state.currentPage, el, points);
            if (!intent) return null;
            const rest = state.intents.filter(
              (entry2) => !(entry2.kind === "motion-path" && entry2.page === intent.page && entry2.elementId === elementId)
            );
            intentSeq += 1;
            const entry = { ...intent, id: intentSeq };
            patch({ intents: [...rest, entry] });
            schedulePersistIntents();
            return entry.id;
          },
          removeIntent(id) {
            patch({ intents: state.intents.filter((entry) => entry.id !== id) });
            schedulePersistIntents();
          },
          clearIntents() {
            patch({ intents: [] });
            schedulePersistIntents();
          },
          /** 当前选中元素 + 意图句 → 直发载荷（不进意图列表）；没选中返回 null。 */
          selectionQuote(note) {
            if (!state.activeKey || !state.selection?.ids.length) return null;
            const page = state.currentPageData ?? null;
            const el = (page?.elements ?? []).find((e) => e.elementId === state.selection.ids[0]);
            if (!el) return null;
            const intent = referenceIntent(state.currentPage, el, note, page?.animations);
            if (!intent) return null;
            const size = state.deck?.size ?? [960, 540];
            return {
              quote: serializeIntents(state.activeKey, size, [intent]),
              summary: intentSummary(state.activeKey, [intent])
            };
          },
          /** 攒下的意图列表 → 直发载荷；列表空返回 null。 */
          intentQuote() {
            if (!state.activeKey || !state.intents.length) return null;
            const size = state.deck?.size ?? [960, 540];
            return {
              quote: serializeIntents(state.activeKey, size, state.intents),
              summary: intentSummary(state.activeKey, state.intents)
            };
          },
          /** 工作台的媒体地址由活动工程的宿主路由提供。 */
          mediaUrl(src) {
            const key = state.activeKey;
            return key ? canvasMediaUrl(src, (path) => api.mediaUrl(state.sessionId, key, path)) : "";
          },
          /**
           * 拉某一页的 AST 进 pagesAst 缓存（ThumbStrip 的 DOM 缩略图按页渲染用）。
           * 已有缓存且 revision 未变则复用；失败静默（缩略图退化为占位）。
           * 竞态守卫：捕获请求时的 activeKey，响应回来比对——切了工程就把旧响应丢掉。
           * 并发守卫：同一页同时被滚动与选中触发时只发一次（in-flight 集合，force 与普通请求分开记）。
           */
          async ensurePageAst(pageIndex, force = false) {
            if (!state.activeKey) return;
            if (pageIndex < 0 || pageIndex >= state.deckPages.length) return;
            const hit = state.pagesAst[pageIndex];
            if (!force && hit && hit.revision === state.lastSeenRevision) return;
            const key = state.activeKey;
            const path = state.deckPages[pageIndex];
            const inflightKey = `${force ? "force" : "auto"}:${key}#${pageIndex}`;
            if (astInflight.has(inflightKey)) return;
            astInflight.add(inflightKey);
            try {
              const res = await api.page(state.sessionId, key, path);
              if (state.activeKey !== key) return;
              patch({
                pagesAst: { ...state.pagesAst, [pageIndex]: { page: res.page, revision: res.revision } }
              });
            } catch {
            } finally {
              astInflight.delete(inflightKey);
            }
          },
          /** 并行拉齐所有页 AST（打开工程 / revision 变化后，ThumbStrip 一次性渲染整列）。 */
          async ensureAllPages(force = false) {
            if (!state.activeKey) return;
            await Promise.all(state.deckPages.map((_, i) => actions.ensurePageAst(i, force)));
          },
          /**
           * 重拉 /project 同步页清单：add/remove/move_page 之后 deck.pages 会变。
           * 只刷新 deck/deckPages——lastSeenRevision 的权威是 /edit 响应（flush 已推进），
           * 这里不覆盖（否则一个迟到的旧 project 响应会把 revision 拽回去）。
           * 失败静默：轮询只在 revision 前进的分支里顺带调用本函数，所以这里失败就是静默丢一次，
           * 要等下一次有人写盘（或下一次 save 成功）才会再拉。
           */
          async syncProjectPages() {
            const key = state.activeKey;
            if (!key) return;
            try {
              const res = await api.project(state.sessionId, key);
              if (state.activeKey !== key) return;
              patch({
                deck: res.deck,
                deckPages: Array.isArray(res.deck?.pages) ? res.deck.pages : []
              });
            } catch {
            }
          },
          /**
           * 累积一杆 op（TextEditor 提交、ThumbStrip 页操作都走这里）：
           * 只是先记入草稿 + 亮「save」，不立即 flush。草稿落地有三条路：
           * ①防抖窗口到期（scheduleFlush，见 STAGE_DEBOUNCE_MS）；②撤销/重做/导出前
           * 主动调 applyDraft；③面板卸载时 dispose 里的 flushNow 兜底。
           */
          async stage(op) {
            if (!state.activeKey) {
              toast("还没有打开工程", "error");
              return false;
            }
            if (state.conflict) {
              toast("先处理上方的冲突再改", "error");
              return false;
            }
            patch(
              state.draft ? { draft: { ...state.draft, ops: [...state.draft.ops, op] } } : { draft: { baseRevision: state.lastSeenRevision, ops: [op] } }
            );
            scheduleFlush();
            return true;
          },
          /** 「撤回」：先刷 draft（撤回只追加，不清空），再调 POST /undo。 */
          async undo() {
            if (!state.activeKey) return;
            if (!await actions.applyDraft()) return;
            if (!state.canUndo) return;
            const key = state.activeKey;
            try {
              const res = await api.undo(state.sessionId, key, state.lastSeenRevision);
              patch({
                lastSeenRevision: res.revision,
                conflict: null,
                externalChange: null,
                currentPageData: null,
                currentPageRevision: -1,
                pagesAst: {},
                // 乐观更新按钮态：undo 成功后游标下降，前方必有快照可重做
                canUndo: false,
                canRedo: true
              });
              void actions.ensurePageLoaded();
              void actions.syncProjectPages();
              void api.state(state.sessionId).then(applyPoll).catch(() => {
              });
              toast("已撤销", "info");
            } catch (error) {
              if (error instanceof ConflictError) {
                patch({ conflict: { revision: error.revision } });
                return;
              }
              toast(`撤销失败：${error.message}`, "error");
            }
          },
          async redo() {
            if (!state.activeKey) return;
            if (!await actions.applyDraft()) return;
            if (!state.canRedo) return;
            const key = state.activeKey;
            try {
              const res = await api.redo(state.sessionId, key, state.lastSeenRevision);
              patch({
                lastSeenRevision: res.revision,
                conflict: null,
                externalChange: null,
                currentPageData: null,
                currentPageRevision: -1,
                pagesAst: {},
                // redo 成功后游标必 > 0；是否还能继续重做以宿主 /state 为准，立即拉一次校准按钮态
                canUndo: true,
                canRedo: false
              });
              void actions.ensurePageLoaded();
              void actions.syncProjectPages();
              void api.state(state.sessionId).then(applyPoll).catch(() => {
              });
              toast("已重做", "info");
            } catch (error) {
              if (error instanceof ConflictError) {
                patch({ conflict: { revision: error.revision } });
                return;
              }
              toast(`重做失败：${error.message}`, "error");
            }
          },
          /**
           * 「恢复到历史版本」：与 undo/redo 同为游标移动，只是目标显式（版本历史抽屉用）。
           * baseRevision 取 lastSeenRevision——和编辑同一条修订基线；409 时亮冲突横幅。
           */
          async restoreRevision(revision) {
            if (!state.activeKey) return false;
            if (!await actions.applyDraft()) return false;
            const key = state.activeKey;
            try {
              const res = await api.restoreHistory(state.sessionId, key, revision, state.lastSeenRevision);
              patch({
                lastSeenRevision: res.revision,
                conflict: null,
                externalChange: null,
                currentPageData: null,
                currentPageRevision: -1,
                pagesAst: {},
                selection: null,
                canUndo: revision > 0,
                canRedo: true
              });
              void actions.ensurePageLoaded();
              void actions.syncProjectPages();
              void api.state(state.sessionId).then(applyPoll).catch(() => {
              });
              toast(`已恢复到 r${revision}`, "info");
              return true;
            } catch (error) {
              if (error instanceof ConflictError) {
                patch({ conflict: { revision: error.revision } });
              }
              toast(`恢复失败：${error.message}`, "error");
              return false;
            }
          },
          /**
           * 「导出 .pptx」：宿主把 pptx 落到工程目录 `export/` 下，回相对路径 + 字节数。
           * 不走浏览器下载——桌面外壳的下载没有可回读的落点，磁盘上的文件才是确定的结果，
           * 所以这里只报告落点（store 不碰 DOM）。
           */
          async exportDeck() {
            if (!state.activeKey) return null;
            if (!await actions.applyDraft()) return null;
            try {
              const saved = await api.exportPptxToProject(state.sessionId, state.activeKey);
              const kb = Math.max(1, Math.round(saved.bytes / 1024));
              toast(`已导出 ${saved.relativePath || saved.filename}（${kb} KB）`, "info", {
                file: saved.absolutePath || void 0,
                lingerMs: 1e4
              });
              return saved;
            } catch (error) {
              toast(`导出失败：${error.message}`, "error", { lingerMs: 3e4 });
              return null;
            }
          },
          /** 面板质检：先 flush 草稿，再跑与 ppt_check 同一条规则层；结果常驻到用户关闭。 */
          async runCheck() {
            if (!state.activeKey) return false;
            if (!await actions.applyDraft()) return false;
            try {
              const result = await api.check(state.sessionId, state.activeKey);
              patch({ qa: result });
              const blockers = result.issues.filter((issue) => issue.severity === "blocker").length;
              toast(result.pass ? "质检通过" : `质检发现 ${blockers} 个阻断`, result.pass ? "info" : "error", { lingerMs: 3e4 });
              return result.pass;
            } catch (error) {
              toast(`质检失败：${error.message}`, "error", { lingerMs: 3e4 });
              return false;
            }
          },
          clearQa() {
            patch({ qa: null });
          },
          /** 面板动效审计：先 flush 草稿，再只读解析工程的连续动效结构。 */
          async runMotionAudit() {
            if (!state.activeKey) return false;
            if (!await actions.applyDraft()) return false;
            try {
              const result = await api.motionAudit(state.sessionId, state.activeKey);
              patch({ motion: result });
              toast(
                result.pass ? "动效审计通过" : `动效审计发现 ${result.summary.blockers} 个阻断`,
                result.pass ? "info" : "error",
                { lingerMs: 3e4 }
              );
              return result.pass;
            } catch (error) {
              toast(`动效审计失败：${error.message}`, "error", { lingerMs: 3e4 });
              return false;
            }
          },
          clearMotion() {
            patch({ motion: null });
          },
          dismissToast() {
            patch({ toast: null });
          },
          /** 冲突时给用户一条非破坏性出路：把未提交草稿复制走，再决定采用哪边。 */
          draftJson() {
            return state.draft ? JSON.stringify(state.draft, null, 2) : null;
          },
          closeLocal() {
            cancelPersistIntents();
            patch({ activeKey: null, draft: null, conflict: null, externalChange: null, qa: null, motion: null, intents: [], status: "empty" });
          },
          /**
           * 「重载」横幅上的确认：用户点头把外部修订拉进来，**丢掉本地 draft**。
           * 只在「外部已修改」横幅上出现——那是它唯一存在的意义。
           */
          async acceptExternal() {
            patch({ externalChange: null, draft: null, conflict: null });
            await reloadActive();
          },
          /** 「冲突」横幅上的「采用服务端版本」：清冲突 + 清草稿，重载磁盘上的样子。 */
          async resolveConflictTheirs() {
            patch({ conflict: null, draft: null });
            await reloadActive();
          },
          flush,
          toast
        };
        return {
          getSnapshot: () => state,
          subscribe: (fn2) => {
            listeners.add(fn2);
            return () => listeners.delete(fn2);
          },
          actions,
          dispose() {
            if (state.draft && state.draft.ops.length && !state.conflict) void flushNow();
            flushPersistIntents();
            for (const timer of toastTimers) clearTimeout(timer);
            toastTimers.clear();
            if (stageTimer) {
              clearTimeout(stageTimer);
              stageTimer = null;
            }
            if (sessionRaceTimer) {
              clearTimeout(sessionRaceTimer);
              sessionRaceTimer = null;
            }
            listeners.clear();
          }
        };
      }

      // client/host-bridge.ts
      function record(value) {
        return typeof value === "object" && value !== null ? value : void 0;
      }
      function fn(value) {
        return typeof value === "function" ? value : void 0;
      }
      function service(ctx, key) {
        const c = ctx;
        try {
          return fn(c?.get) ? c.get(key) : void 0;
        } catch {
          return void 0;
        }
      }
      function safeCall(f, fallback) {
        if (!f) return fallback;
        try {
          return f();
        } catch {
          return fallback;
        }
      }
      async function safeAwait(f, errorMessage) {
        if (!f) return errorMessage;
        try {
          await f();
          return null;
        } catch (error) {
          return `${errorMessage}：${error.message}`;
        }
      }
      function slotActions(slotProps) {
        if (!slotProps) return void 0;
        const nested = record(slotProps.inputActions);
        return nested ?? slotProps;
      }
      function resolveRoutes(ctx, sessionId) {
        const notes = [];
        const sessions = record(service(ctx, "sessions"));
        const scope = fn(sessions?.scope);
        let actx;
        try {
          actx = scope ? sessions.scope(sessionId) : void 0;
        } catch (error) {
          notes.push(`sessions.scope 抛出：${error.message}`);
          actx = void 0;
        }
        if (!actx) notes.push("会话作用域不可用（sessions.scope 未就绪或会话未注册）");
        let conversation;
        if (actx) {
          try {
            conversation = service(actx, "conversation");
          } catch {
            conversation = void 0;
          }
        }
        if (!conversation) notes.push("conversation 服务不可用");
        let input;
        const forFn = fn(record(conversation?.input)?.for);
        if (forFn && actx) {
          try {
            input = conversation.input.for(actx);
          } catch (error) {
            notes.push(`input.for 抛出：${error.message}`);
          }
        }
        return { input, conversation, notes };
      }
      async function writeClipboard(text) {
        try {
          const clip = globalThis.navigator?.clipboard;
          const write = fn(clip?.writeText);
          if (!write) return "剪贴板不可用";
          await clip.writeText(text);
          return null;
        } catch (error) {
          return `剪贴板写入失败：${error.message}`;
        }
      }
      function createHostBridge(ctx, sessionId, getSlotProps) {
        const probe = () => {
          const slotProps = record(getSlotProps?.());
          const actions = slotActions(slotProps);
          const routeProps = Boolean(fn(actions?.insertQuote) && fn(actions?.submit));
          const { input, conversation, notes } = resolveRoutes(ctx, sessionId);
          const routeInput = Boolean(fn(input?.insertQuote) && fn(input?.submit));
          const routeSend = Boolean(fn(conversation?.send));
          return {
            routeProps,
            routeInput,
            routeSend,
            inputMethods: {
              insertQuote: Boolean(fn(input?.insertQuote)),
              setDraft: Boolean(fn(input?.setDraft)),
              addReferences: Boolean(fn(input?.addReferences)),
              canInsertReferences: Boolean(fn(input?.canInsertReferences)),
              submit: Boolean(fn(input?.submit)),
              notify: Boolean(fn(input?.notify))
            },
            propKeys: slotProps ? Object.keys(slotProps) : [],
            actionKeys: actions ? Object.keys(actions) : [],
            notes
          };
        };
        const sendQuote = async (payload) => {
          const note = (payload.note ?? "").trim();
          const slotProps = record(getSlotProps?.());
          const actions = slotActions(slotProps);
          const { input, conversation, notes } = resolveRoutes(ctx, sessionId);
          if (actions && fn(actions.insertQuote) && fn(actions.submit)) {
            try {
              if (note && fn(actions.insertText) && fn(actions.captureInsertion)) {
                const span = actions.captureInsertion();
                actions.insertText(note, span);
              }
              const okQ = actions.insertQuote(
                payload.quote,
                payload.summary
              );
              if (!okQ) return { ok: false, route: "props", detail: "槽位 insertQuote 被编辑器拒绝（返回 false）" };
              actions.submit();
              return { ok: true, route: "props", detail: "已由槽位动作面直发（insertText+insertQuote+submit）" };
            } catch (error) {
              notes.push(`路线甲失败：${error.message}`);
            }
          }
          if (fn(input?.insertQuote) && fn(input?.submit)) {
            try {
              const merged = note ? `${note}

      ${payload.quote}` : payload.quote;
              const okQ = input.insertQuote(merged, {
                ...payload.summary,
                body: note || payload.summary.body
              });
              if (!okQ) return { ok: false, route: "input", detail: "输入门面 insertQuote 被编辑器拒绝（返回 false）" };
              input.submit();
              return { ok: true, route: "input", detail: "已由会话输入门面直发（insertQuote+submit）" };
            } catch (error) {
              notes.push(`路线乙失败：${error.message}`);
            }
          }
          const text = [note, payload.quote].filter(Boolean).join("\n\n");
          const sendErr = await safeAwait(
            fn(conversation?.send) ? conversation.send.bind(conversation, text) : void 0,
            "conversation.send 不可用"
          );
          if (!sendErr) return { ok: true, route: "send", detail: "已由 conversation.send 整条直发（排队回合）" };
          const clipErr = await writeClipboard(text);
          const why = [sendErr, ...notes].filter(Boolean).join("；");
          return {
            ok: false,
            route: "clipboard",
            detail: clipErr ? `没有送达：${why}；${clipErr}。请手动复制意图文本粘贴到对话框。` : `没有直发通道（${why}）。意图文本已复制到剪贴板，请手动粘贴发送。`
          };
        };
        const sendPlain = (text) => sendQuote({
          quote: '{"v":"deck-intent/v1","probe":"note-only"}',
          summary: { label: "deck-intent", title: "工作台意图", body: text.slice(0, 80) },
          note: text
        });
        const insertReferenceChip = async (ref) => {
          const { input, conversation, notes } = resolveRoutes(ctx, sessionId);
          if (fn(input?.addReferences) && fn(input?.submit)) {
            try {
              const canInsert = fn(input.canInsertReferences) ? safeCall(input.canInsertReferences, true) : true;
              if (!canInsert) {
                return { ok: false, route: "input", detail: "输入框正忙（提交进行中），稍后再试" };
              }
              const ok = input.addReferences([ref]);
              if (!ok) return { ok: false, route: "input", detail: "addReferences 被编辑器拒绝（返回 false）" };
              input.submit();
              return {
                ok: true,
                route: "input",
                detail: "芯片已插入并触发提交；自定义 source 宿主可能无序列化器（会横幅告警且不发送），以对话里实际出现为准"
              };
            } catch (error) {
              notes.push(`引用芯片失败：${error.message}`);
            }
          }
          const text = ref.clipboardText;
          const sendErr = await safeAwait(
            fn(conversation?.send) ? conversation.send.bind(conversation, text) : void 0,
            "conversation.send 不可用"
          );
          if (!sendErr) return { ok: true, route: "send", detail: "引用芯片通道缺席，已按纯文本整条直发" };
          const clipErr = await writeClipboard(text);
          return {
            ok: false,
            route: "clipboard",
            detail: clipErr ? `没有送达：${sendErr}；${clipErr}` : `引用芯片通道缺席（${sendErr}）。文本已复制到剪贴板，请手动粘贴。`
          };
        };
        return { sessionId, probe, sendQuote, sendPlain, insertReferenceChip };
      }

      // client/styles.ts
      var STYLE_TAG_ID = "deck-craft-studio/panel.css";
      var CSS = `
      /* ── 0. token 层：宿主的 --dsw-* 映射成面板内好用的短名（都带兜底，老宿主也不白块）── */
      .ppt-root{
        --ppt-bg:var(--dsw-alias-bg-base);
        --ppt-bg-raised:var(--dsw-alias-bg-layer-1);
        --ppt-bg-float:var(--dsw-alias-bg-layer-2);
        --ppt-bg-stage:var(--dsw-alias-bg-document-preview);
        --ppt-bg-skeleton:var(--dsw-alias-bg-skeleton);
        --ppt-ink:var(--dsw-alias-label-primary);
        --ppt-ink-2:var(--dsw-alias-label-secondary);
        --ppt-ink-3:var(--dsw-alias-label-tertiary);
        --ppt-ink-4:var(--dsw-alias-label-caption);
        --ppt-ink-on-solid:var(--dsw-alias-label-primary-foreground);
        --ppt-line-1:var(--dsw-alias-border-l1);
        --ppt-line-2:var(--dsw-alias-border-l2);
        --ppt-line-3:var(--dsw-alias-border-l3);
        --ppt-line-4:var(--dsw-alias-border-l4);
        --ppt-hover:var(--dsw-alias-interactive-bg-hover);
        --ppt-active:var(--dsw-alias-interactive-bg-active);
        --ppt-hover-accent:var(--dsw-alias-interactive-bg-hover-accent);
        --ppt-accent:var(--dsw-alias-state-business-primary);
        --ppt-ok:var(--dsw-alias-state-success-primary);
        --ppt-warn:var(--dsw-alias-state-warn-primary);
        --ppt-err:var(--dsw-alias-state-error-primary);
        --ppt-solid:var(--dsw-alias-button-primary-fill);
        --ppt-solid-hover:var(--dsw-alias-button-primary-hover);
        --ppt-menu-fill:var(--dsw-menu-surface-fill,var(--dsw-alias-bg-layer-2));
        --ppt-menu-blur:var(--dsw-menu-backdrop-filter,none);
        --ppt-r-xs:var(--dsw-radius-xs,4px);
        --ppt-r-sm:var(--dsw-radius-sm,8px);
        --ppt-r-md:var(--dsw-radius-md,12px);
        --ppt-r-lg:var(--dsw-radius-lg,16px);
        --ppt-shadow-1:var(--dsw-shadow-lv1);
        --ppt-elev:var(--dsw-elevation-prominent);
        --ppt-elev-soft:var(--dsw-elevation-soft);
        --ppt-ease:var(--ds-ease-in-out,cubic-bezier(.4,0,.2,1));
        --ppt-dur:var(--ds-transition-duration,.2s);
        --ppt-dur-fast:var(--ds-transition-duration-fast,.1s);
        --ppt-hairline:var(--dsh-hairline-width,.5px);
        --ppt-h:28px;
        --ppt-fs-11:11px;--ppt-lh-11:14px;
        --ppt-fs-12:12px;--ppt-lh-12:18px;
        --ppt-fs-13:13px;--ppt-lh-13:20px;
        --ppt-fs-14:14px;--ppt-lh-14:22px;
        --ppt-mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;

        display:flex;flex-direction:column;height:100%;min-height:0;
        color:var(--ppt-ink);background:var(--ppt-bg);
        font-size:var(--dsh-content-font-size-secondary,13px);line-height:1.5;
        -webkit-font-smoothing:antialiased;
      }
      .ppt-root *{box-sizing:border-box}
      .ppt-root p{margin:0}
      /* 焦点环直接吃宿主的两个变量（不在这层再起别名）：宿主在 pointer 模态下会把
         --dsw-focus-ring-color 置成 transparent 来抑制非输入控件的环，别名会把它挡掉。 */
      .ppt-root :focus-visible{
        outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));
        outline-offset:2px;
      }
      .ppt-spacer{flex:1 1 auto;min-width:0}

      /* ── 1. 按钮（对齐 DSH Button 紧凑档：28px / 圆角 8 / 12px 字 / gap 4）── */
      .ppt-btn{
        display:inline-flex;align-items:center;justify-content:center;gap:4px;flex:none;
        height:var(--ppt-h);padding:0 10px;
        font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);
        color:var(--ppt-ink);background:transparent;border:0;border-radius:var(--ppt-r-sm);
        cursor:pointer;white-space:nowrap;
        transition:background-color var(--ppt-dur-fast) var(--ppt-ease),color var(--ppt-dur-fast) var(--ppt-ease);
      }
      .ppt-btn svg{flex:none;width:15px;height:15px}
      @media (hover:hover){ .ppt-btn:hover:not(:disabled){background:var(--ppt-hover)} }
      .ppt-btn:active:not(:disabled){background:var(--ppt-active)}
      .ppt-btn:disabled{opacity:.4;cursor:not-allowed}
      .ppt-btn-on,.ppt-btn-on:hover:not(:disabled){background:var(--ppt-hover);color:var(--ppt-ink)}
      .ppt-btn-primary{background:var(--ppt-solid);color:var(--ppt-ink-on-solid)}
      @media (hover:hover){ .ppt-btn-primary:hover:not(:disabled){background:var(--ppt-solid-hover)} }
      .ppt-btn-primary:active:not(:disabled){background:var(--ppt-solid-hover)}
      .ppt-btn-outline{box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-3)}

      /* ── 2. 图标钮（对齐右侧栏工具钮：28×28 / 15px 字形 / 圆角 8 / 次级墨色）── */
      .ppt-iconbtn{
        display:inline-flex;align-items:center;justify-content:center;flex:none;
        width:var(--ppt-h);height:var(--ppt-h);padding:0;
        color:var(--ppt-ink-2);background:transparent;border:0;border-radius:var(--ppt-r-sm);
        cursor:pointer;
        transition:background-color var(--ppt-dur-fast) var(--ppt-ease),color var(--ppt-dur-fast) var(--ppt-ease);
      }
      .ppt-iconbtn svg{width:15px;height:15px}
      @media (hover:hover){ .ppt-iconbtn:hover:not(:disabled){color:var(--ppt-ink);background:var(--ppt-hover)} }
      .ppt-iconbtn:active:not(:disabled){background:var(--ppt-active)}
      .ppt-iconbtn:disabled{opacity:.4;cursor:not-allowed}
      .ppt-iconbtn[data-on="true"]{color:var(--ppt-ink);background:var(--ppt-hover)}
      .ppt-iconbtn-sm{width:22px;height:22px;border-radius:var(--ppt-r-xs)}
      .ppt-iconbtn-sm svg{width:13px;height:13px}

      /* ── 3. 徽标与状态点（对齐 DSH Tag：胶囊 / 1px 8px / 11px / 500）── */
      .ppt-tag{
        display:inline-flex;align-items:center;gap:4px;flex:none;
        height:18px;padding:0 8px;border-radius:999px;
        font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);font-weight:500;white-space:nowrap;
        color:var(--ppt-ink-2);background:var(--ppt-hover);
      }
      .ppt-tag[data-tone="solid"]{color:var(--ppt-ink-on-solid);background:var(--ppt-solid)}
      .ppt-tag[data-tone="ok"]{color:var(--ppt-ok);background:color-mix(in srgb,var(--ppt-ok) 12%,transparent)}
      .ppt-tag[data-tone="warn"]{color:var(--ppt-warn);background:color-mix(in srgb,var(--ppt-warn) 14%,transparent)}
      .ppt-tag[data-tone="err"]{color:var(--ppt-err);background:color-mix(in srgb,var(--ppt-err) 12%,transparent)}
      .ppt-tag[data-tone="accent"]{color:var(--ppt-accent);background:var(--ppt-hover-accent)}
      .ppt-dot{flex:none;width:6px;height:6px;border-radius:50%;background:var(--ppt-ink-4)}
      .ppt-dot[data-kind="ok"]{background:var(--ppt-ok)}
      .ppt-dot[data-kind="warn"]{background:var(--ppt-warn)}
      .ppt-dot[data-kind="err"]{background:var(--ppt-err)}
      .ppt-dot[data-kind="accent"]{background:var(--ppt-accent)}

      /* ── 4. 表单字段（对齐 DSH Input：0.5px l4 边 / 聚焦品牌蓝边 + 柔环）── */
      .ppt-field,
      .ppt-intentbar-input,
      .ppt-inspector input[type='text'],
      .ppt-inspector input[type='number'],
      .ppt-inspector select,
      .ppt-inspector textarea{
        width:100%;min-width:0;height:var(--ppt-h);padding:0 8px;
        font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);
        color:var(--ppt-ink);background:var(--ppt-bg-raised);
        border:var(--ppt-hairline) solid var(--ppt-line-4);border-radius:var(--ppt-r-sm);
        outline:none;
        transition:border-color var(--ppt-dur-fast) var(--ppt-ease),box-shadow var(--ppt-dur-fast) var(--ppt-ease);
      }
      .ppt-inspector textarea{height:auto;min-height:64px;padding:6px 8px;line-height:var(--ppt-lh-13);resize:vertical}
      .ppt-field::placeholder,.ppt-intentbar-input::placeholder{color:var(--ppt-ink-4)}
      .ppt-field:focus,.ppt-intentbar-input:focus,
      .ppt-inspector input[type='text']:focus,
      .ppt-inspector input[type='number']:focus,
      .ppt-inspector select:focus,
      .ppt-inspector textarea:focus{
        outline:none;border-color:var(--ppt-accent);box-shadow:0 0 0 3px var(--ppt-hover-accent);
      }

      /* ── 5. 浮层菜单（对齐 MenuSurface：毛玻璃 + 16 圆角 + prominent 阴影）── */
      .ppt-menu{
        background:var(--ppt-menu-fill);
        -webkit-backdrop-filter:var(--ppt-menu-blur);
        backdrop-filter:var(--ppt-menu-blur);
        border-radius:var(--ppt-r-lg);
        box-shadow:var(--ppt-elev);
        padding:4px;
      }
      .ppt-menu-item{
        display:flex;align-items:center;gap:8px;width:100%;
        height:var(--ppt-h);padding:0 8px;
        font-size:var(--ppt-fs-13);line-height:var(--ppt-lh-13);color:var(--ppt-ink);
        background:transparent;border:0;border-radius:var(--ppt-r-sm);cursor:pointer;text-align:left;
      }
      @media (hover:hover){ .ppt-menu-item:hover:not(:disabled){background:var(--ppt-hover)} }
      .ppt-menu-item:active:not(:disabled){background:var(--ppt-active)}
      .ppt-menu-item:disabled{opacity:.4;cursor:not-allowed}
      .ppt-menu-sep{height:var(--ppt-hairline);margin:4px 6px;background:var(--ppt-line-2)}
      .ppt-menu-note{padding:6px 8px;font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-2)}

      /* ── 6. 结果面板（质检 / 动效 / 诊断共用）── */
      .ppt-sheet{
        flex:none;display:flex;flex-direction:column;min-height:0;max-height:220px;
        background:var(--ppt-bg-raised);
        border-bottom:var(--ppt-hairline) solid var(--ppt-line-3);
      }
      .ppt-sheet-head{
        display:flex;align-items:center;gap:8px;flex:none;
        height:36px;padding:0 6px 0 12px;
        border-bottom:var(--ppt-hairline) solid var(--ppt-line-3);
      }
      .ppt-sheet-title{font-size:var(--ppt-fs-13);line-height:var(--ppt-lh-13);font-weight:500;color:var(--ppt-ink);white-space:nowrap}
      .ppt-sheet-meta{
        min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
        font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-3);
      }
      .ppt-sheet-list{margin:0;padding:4px;list-style:none;overflow-y:auto;display:flex;flex-direction:column;gap:2px}
      .ppt-sheet-item{display:flex;gap:8px;padding:6px 8px;border-radius:var(--ppt-r-sm)}
      .ppt-sheet-item>.ppt-dot{margin-top:6px}
      .ppt-sheet-item-body{display:flex;flex-direction:column;gap:2px;min-width:0}
      .ppt-sheet-item-title{font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);font-weight:500;color:var(--ppt-ink)}
      .ppt-sheet-item-desc{font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-2);overflow-wrap:anywhere}
      .ppt-sheet-item-sug{font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3);overflow-wrap:anywhere}
      .ppt-sheet-note{margin:0;padding:6px 12px 8px;font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3)}

      /* ── 7. 横幅（冲突 / 外部修改 / 错误）── */
      /* 窄栏下按钮整块换到第二行（右对齐），正文永远拿得到整行宽度——不靠视口媒体查询，
         面板宽度由宿主侧栏拖拽决定，视口宽度在这里没有参考价值。 */
      .ppt-banner{
        display:flex;align-items:center;gap:8px;flex:none;flex-wrap:wrap;
        padding:8px 12px;
        font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink);
        background:var(--ppt-bg-raised);
        border-bottom:var(--ppt-hairline) solid var(--ppt-line-3);
      }
      .ppt-banner-text{flex:1 1 320px;min-width:0}
      .ppt-banner-actions{display:flex;align-items:center;gap:4px;flex:none;margin-left:auto}

      /* ── 8. 顶栏（对齐原生面板头：38px / 0.5px 分隔 / 图标钮 + 一个主按钮）── */
      .ppt-head{
        display:flex;align-items:center;gap:4px;flex:none;
        height:38px;padding:0 6px 0 12px;
        border-bottom:var(--ppt-hairline) solid var(--ppt-line-3);
      }
      .ppt-head-title{display:flex;align-items:center;gap:6px;min-width:0;flex:0 1 auto}
      .ppt-head-name{
        min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
        font-size:var(--ppt-fs-13);line-height:var(--ppt-lh-13);font-weight:500;color:var(--ppt-ink);
      }
      .ppt-head-meta{display:flex;align-items:center;gap:6px;flex:none}
      .ppt-head-tools{display:flex;align-items:center;gap:2px;flex:none}

      /* ── 9. 三栏骨架 ── */
      .ppt-workbench{display:flex;flex:1 1 auto;min-height:0;position:relative}
      .ppt-center{display:flex;flex-direction:column;flex:1 1 auto;min-width:0;min-height:0}
      .ppt-rail{display:flex;flex:none;min-height:0;position:relative}
      .ppt-rail-left{border-right:var(--ppt-hairline) solid var(--ppt-line-3)}
      .ppt-rail-right{border-left:var(--ppt-hairline) solid var(--ppt-line-3)}
      .ppt-rail-handle{
        flex:none;width:16px;padding:0;border:0;cursor:pointer;
        background:transparent;color:var(--ppt-ink-3);
        display:flex;align-items:center;justify-content:center;
        border-right:var(--ppt-hairline) solid var(--ppt-line-3);
      }
      .ppt-rail-handle-glyph{
        display:flex;align-items:center;justify-content:center;
        width:14px;height:40px;border-radius:var(--ppt-r-sm);
        transition:background-color var(--ppt-dur-fast) var(--ppt-ease),color var(--ppt-dur-fast) var(--ppt-ease);
      }
      @media (hover:hover){
        .ppt-rail-handle:hover{color:var(--ppt-ink)}
        .ppt-rail-handle:hover .ppt-rail-handle-glyph{background:var(--ppt-hover)}
      }

      /* ── 10. 缩略图栏 ── */
      .ppt-thumbs{
        width:112px;flex:none;display:flex;flex-direction:column;gap:6px;
        padding:8px 6px;overflow-y:auto;scrollbar-gutter:stable;
      }
      .ppt-thumbs-head{display:flex;align-items:center;gap:4px;flex:none}
      .ppt-thumbs-head>.ppt-btn{flex:1 1 auto;min-width:0}
      .ppt-thumbs-empty{padding:4px 2px;font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3)}
      .ppt-thumblist{display:flex;flex-direction:column;gap:2px}
      .ppt-thumbrow{position:relative;display:flex;flex-direction:column;padding:2px;border-radius:var(--ppt-r-sm)}
      .ppt-thumbrow-dragging{opacity:.4}
      @media (hover:hover){ .ppt-thumbrow:hover{background:var(--ppt-hover)} }
      .ppt-thumbrow-on{background:var(--ppt-active)}
      .ppt-thumb{
        display:block;position:relative;width:100%;padding:0;
        aspect-ratio:16/9;overflow:hidden;cursor:pointer;
        background:var(--ppt-bg-raised);
        border:var(--ppt-hairline) solid var(--ppt-line-2);border-radius:var(--ppt-r-xs);
        transition:border-color var(--ppt-dur-fast) var(--ppt-ease),box-shadow var(--ppt-dur-fast) var(--ppt-ease);
      }
      .ppt-thumbrow-on .ppt-thumb{border-color:var(--ppt-accent);box-shadow:0 0 0 1.5px var(--ppt-accent)}
      .ppt-thumb-num{
        position:absolute;left:4px;bottom:4px;z-index:2;
        min-width:16px;height:16px;padding:0 4px;border-radius:var(--ppt-r-xs);
        display:inline-flex;align-items:center;justify-content:center;
        font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);
        color:var(--ppt-ink-2);background:var(--ppt-bg-float);
        box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-2);
      }
      .ppt-thumb-actions{
        position:absolute;top:4px;right:4px;z-index:2;display:flex;gap:2px;
        opacity:0;transition:opacity var(--ppt-dur-fast) var(--ppt-ease);
      }
      /* 复制 / 删除只在 hover 或键盘聚焦时浮出；触屏没有 hover，直接常驻（否则是不可见的可点区域） */
      @media (hover:hover){ .ppt-thumbrow:hover .ppt-thumb-actions{opacity:1} }
      .ppt-thumbrow:focus-within .ppt-thumb-actions{opacity:1}
      @media (hover:none){ .ppt-thumb-actions{opacity:1} }
      .ppt-thumb-action{
        width:22px;height:22px;padding:0;border:0;border-radius:var(--ppt-r-xs);
        display:inline-flex;align-items:center;justify-content:center;
        color:var(--ppt-ink-2);background:var(--ppt-bg-float);cursor:pointer;
        box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-2),var(--ppt-shadow-1);
        transition:color var(--ppt-dur-fast) var(--ppt-ease),background-color var(--ppt-dur-fast) var(--ppt-ease);
      }
      .ppt-thumb-action svg{width:13px;height:13px}
      @media (hover:hover){ .ppt-thumb-action:hover:not(:disabled){color:var(--ppt-ink);background:var(--ppt-bg-raised)} }
      .ppt-thumb-action:disabled{opacity:.4;cursor:not-allowed}
      .ppt-thumb-gap{height:4px;margin:0 2px;border-radius:var(--ppt-r-xs);transition:background-color var(--ppt-dur-fast) var(--ppt-ease)}
      .ppt-thumb-gap-over{background:var(--ppt-accent)}
      .ppt-thumb-preview-placeholder{
        position:relative;width:100%;height:100%;
        display:flex;align-items:center;justify-content:center;
        color:var(--ppt-ink-3);font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);
      }
      .ppt-thumb-skeleton{position:absolute;inset:0;background:var(--ppt-bg-skeleton);animation:ppt-pulse 1.4s var(--ppt-ease) infinite}
      .ppt-thumb-label{position:relative;z-index:1}

      /* ── 11. 画布（对齐原生文档预览：stage 底色 + prominent 阴影）── */
      .ppt-stage{
        flex:1 1 auto;min-width:0;min-height:0;
        display:flex;align-items:center;justify-content:center;
        padding:16px;background:var(--ppt-bg-stage);
      }
      .ppt-stage-empty{width:100%;height:100%}
      .ppt-stage-pptd{width:100%;height:100%}
      .ppt-stage .pptd-canvas{box-shadow:var(--ppt-elev)}

      /* ── 12. PptdView（DOM 直渲画布）── */
      .pptd-viewport{position:relative;width:100%;height:100%;overflow:hidden}
      /* 逻辑画布：固定 pt 尺寸，以左上角为原点 translate + scale。
         排版基线 reset：规格默认 18pt/MiSans/单倍行距；不 reset 会继承面板 UI 的字号与字体族。 */
      .pptd-canvas{
        position:absolute;left:0;top:0;transform-origin:0 0;box-sizing:border-box;
        font-size:18px;line-height:1.2;font-family:MiSans,sans-serif;color:#1A1A1A;
        text-align:left;font-weight:normal;font-style:normal;letter-spacing:normal;
        text-transform:none;text-indent:0;white-space:normal;word-spacing:normal;
      }
      .ppt-thumb-pptd{width:100%;height:100%;pointer-events:none}
      .pptd-text{overflow:hidden;box-sizing:border-box}
      .pptd-text p{margin:0}
      .pptd-text a{color:#0563C1;text-decoration:underline}
      .pptd-text-gradient *{color:transparent !important}
      .pptd-shape,.pptd-image,.pptd-line{box-sizing:border-box}

      /* ── 13. 选择层（画布内 pt 坐标，随 canvas scale）── */
      .ppt-overlay{position:absolute;inset:0;pointer-events:none}
      .ppt-overlay-active{pointer-events:auto;cursor:default}
      .ppt-element{
        position:absolute;pointer-events:auto;cursor:pointer;box-sizing:border-box;
        border:1px solid transparent;border-radius:2px;
        transition:border-color var(--ppt-dur-fast) var(--ppt-ease),background-color var(--ppt-dur-fast) var(--ppt-ease);
      }
      @media (hover:hover){
        .ppt-element:hover{border-color:var(--ppt-accent);background:var(--ppt-hover-accent)}
      }
      .ppt-element-on,.ppt-element-on:hover{border:1.5px solid var(--ppt-accent);background:transparent}
      .ppt-element-on:focus-visible{outline:none}
      .ppt-element-text{cursor:text}
      .ppt-element-draggable{cursor:move;touch-action:none}
      .ppt-element-intent{
        position:absolute;top:-24px;right:0;
        height:20px;padding:0 8px;
        display:inline-flex;align-items:center;
        font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);white-space:nowrap;cursor:pointer;
        color:var(--ppt-ink);background:var(--ppt-bg-float);
        border:0;border-radius:999px;
        box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-2),var(--ppt-shadow-1);
      }
      @media (hover:hover){ .ppt-element-intent:hover{background:var(--ppt-bg-raised)} }
      .ppt-element-path{right:auto;left:0;cursor:crosshair}

      /* 画路线层：透明 SVG 盖在画布上，仅激活时收指针事件 */
      .ppt-pathdraw{position:absolute;inset:0;pointer-events:none;overflow:visible}
      .ppt-pathdraw-active{pointer-events:auto;cursor:crosshair;touch-action:none}
      .ppt-pathdraw-live{fill:none;stroke:var(--ppt-accent);stroke-width:2;stroke-dasharray:6 4;pointer-events:none}
      .ppt-pathdraw-recorded{fill:none;stroke:var(--ppt-accent);stroke-width:2;pointer-events:none;opacity:.75}
      .ppt-pathdraw-dot{fill:var(--ppt-accent);pointer-events:none}
      .ppt-pathdraw-hint{
        position:absolute;left:50%;top:8px;transform:translateX(-50%);
        padding:4px 10px;border-radius:999px;white-space:nowrap;pointer-events:none;
        font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);
        color:var(--ppt-ink);background:var(--ppt-bg-float);
        box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-2),var(--ppt-shadow-1);
      }

      /* 就地编辑器（盖在 Stage 上，bounds 与元素对齐） */
      .ppt-textedit{
        position:absolute;z-index:10;display:flex;
        padding:2px;margin:0;
        border:1.5px solid var(--ppt-accent);border-radius:var(--ppt-r-xs);
        background:var(--ppt-bg-raised);color:var(--ppt-ink);font:inherit;outline:none;
        box-shadow:var(--ppt-elev);white-space:pre-wrap;overflow:hidden;
      }

      /* ── 14. 意图条 ── */
      .ppt-intentbar{
        flex:none;display:flex;flex-direction:column;gap:6px;
        padding:8px 12px;background:var(--ppt-bg);
        border-top:var(--ppt-hairline) solid var(--ppt-line-3);
      }
      .ppt-intentbar-row{display:flex;align-items:center;gap:6px;min-width:0}
      .ppt-intentbar-target{
        flex:none;max-width:132px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
        font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-3);
      }
      .ppt-intentbar-input{flex:1 1 0;width:auto}
      .ppt-intentbar-list{flex-wrap:wrap;gap:4px}
      .ppt-intent-chip{
        display:inline-flex;align-items:center;gap:2px;max-width:240px;
        height:22px;padding:0 2px 0 8px;border-radius:999px;
        font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);
        color:var(--ppt-ink);background:var(--ppt-bg-raised);
        box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-2);
      }
      .ppt-intent-chip-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .ppt-intent-chip-x{
        flex:none;width:18px;height:18px;padding:0;border:0;border-radius:50%;
        display:inline-flex;align-items:center;justify-content:center;
        background:transparent;color:var(--ppt-ink-3);cursor:pointer;
        transition:color var(--ppt-dur-fast) var(--ppt-ease),background-color var(--ppt-dur-fast) var(--ppt-ease);
      }
      .ppt-intent-chip-x svg{width:11px;height:11px}
      @media (hover:hover){ .ppt-intent-chip-x:hover{color:var(--ppt-err);background:var(--ppt-hover)} }

      /* ── 15. 属性面板 ── */
      .ppt-inspector{
        width:196px;flex:none;display:flex;flex-direction:column;gap:10px;
        padding:10px;overflow-y:auto;scrollbar-gutter:stable;
      }
      .ppt-inspector-head{display:flex;align-items:center;gap:6px;min-width:0}
      .ppt-inspector-id{
        flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
        font-family:var(--ppt-mono);font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink);
      }
      .ppt-inspector-empty{margin:0;font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-3)}
      .ppt-inspector-row{display:flex;flex-direction:column;gap:4px;min-width:0}
      .ppt-inspector-label,
      .ppt-inspector-row>span:first-child{
        font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-2);
      }
      .ppt-inspector-labelrow{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
      .ppt-inspector-modes{display:inline-flex;gap:2px;padding:2px;border-radius:var(--ppt-r-sm);background:var(--ppt-hover)}
      .ppt-btn-mode{height:22px;padding:0 8px;border-radius:var(--ppt-r-xs);font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-2)}
      .ppt-btn-mode.ppt-btn-on{background:var(--ppt-bg);color:var(--ppt-ink);box-shadow:var(--ppt-shadow-1)}
      .ppt-inspector-actions{display:inline-flex;gap:2px}
      .ppt-inspector-actions .ppt-btn{
        height:22px;padding:0 6px;font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);
        box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-3);
      }
      .ppt-inspector-swatches{display:flex;flex-wrap:wrap;gap:4px}
      .ppt-inspector-swatch{
        width:20px;height:20px;padding:0;border:0;border-radius:var(--ppt-r-xs);cursor:pointer;
        box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-3);
        transition:box-shadow var(--ppt-dur-fast) var(--ppt-ease);
      }
      @media (hover:hover){
        .ppt-inspector-swatch:hover{box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-4),0 0 0 2px var(--ppt-hover)}
      }
      .ppt-inspector-swatch-on,.ppt-inspector-swatch-on:hover{box-shadow:0 0 0 1.5px var(--ppt-accent)}
      .ppt-inspector-color{
        width:28px;height:28px;padding:0;border:0;border-radius:var(--ppt-r-xs);cursor:pointer;background:transparent;
        box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-3);
      }
      .ppt-inspector-ref{font-family:var(--ppt-mono);font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3)}
      .ppt-inspector-hint{
        display:flex;align-items:flex-start;gap:4px;
        font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3);
      }
      .ppt-inspector-hint svg{flex:none;margin-top:2px}
      .ppt-inspector-pair{display:flex;gap:4px}
      .ppt-inspector-pair>*{flex:1 1 0;min-width:0;width:auto}
      .ppt-inspector-bounds{display:grid;grid-template-columns:1fr 1fr;gap:4px}
      .ppt-inspector-bounds label{display:flex;align-items:center;gap:4px;min-width:0}
      .ppt-inspector-bounds label>span{flex:none;width:10px;font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3)}
      .ppt-inspector-bounds input{flex:1 1 auto;min-width:0}
      .ppt-inspector-table{display:grid;gap:3px}
      .ppt-inspector-table input{
        width:100%;min-width:0;height:26px;padding:0 6px;
        font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink);
        background:var(--ppt-bg-raised);border:var(--ppt-hairline) solid var(--ppt-line-4);border-radius:var(--ppt-r-xs);
        outline:none;
      }
      .ppt-inspector-table input:focus{border-color:var(--ppt-accent);box-shadow:0 0 0 3px var(--ppt-hover-accent)}
      .ppt-inspector input[type='file']{font-size:var(--ppt-fs-11);color:var(--ppt-ink-3)}
      .ppt-inspector input[type='file']::file-selector-button{
        height:24px;margin-right:6px;padding:0 8px;
        font:inherit;font-size:var(--ppt-fs-11);color:var(--ppt-ink);
        background:transparent;border:0;border-radius:var(--ppt-r-xs);cursor:pointer;
        box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-3);
      }

      /* ── 16. 页脚状态条 ── */
      .ppt-statusbar{
        display:flex;align-items:center;gap:6px;flex:none;
        height:24px;padding:0 6px 0 12px;
        font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-3);
        background:var(--ppt-bg);
        border-top:var(--ppt-hairline) solid var(--ppt-line-3);
      }
      .ppt-statusbar-text{flex:1 1 auto;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
      .ppt-statusbar[data-kind="error"]{color:var(--ppt-err)}
      /* 错误提示的关闭钮：18px，比顶栏图标钮小一档，跟着状态条的 24px 行高走 */
      .ppt-statusbar-close{flex:none;width:18px;height:18px;color:var(--ppt-ink-3)}
      .ppt-openwith{position:relative;flex:none;display:inline-flex}
      .ppt-openwith-btn{height:20px;padding:0 6px;font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-2)}
      .ppt-openwith-menu{
        position:absolute;right:0;bottom:calc(100% + 6px);z-index:40;
        min-width:220px;max-height:320px;overflow-y:auto;display:flex;flex-direction:column;
      }
      .ppt-openwith-icon{
        width:16px;height:16px;flex:none;object-fit:contain;
        display:inline-flex;align-items:center;justify-content:center;color:var(--ppt-ink-2);
      }
      .ppt-openwith-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .ppt-openwith-default{font-style:normal;color:var(--ppt-ink-3)}

      /* ── 17. 版本历史抽屉 ── */
      .ppt-history{
        position:absolute;top:0;right:0;bottom:0;width:320px;z-index:20;
        display:flex;flex-direction:column;min-height:0;
        background:var(--ppt-bg);
        border-left:var(--ppt-hairline) solid var(--ppt-line-3);
        box-shadow:var(--ppt-elev);
      }
      .ppt-history:focus{outline:none}
      .ppt-history-head{
        display:flex;align-items:center;gap:8px;flex:none;
        height:38px;padding:0 6px 0 12px;
        border-bottom:var(--ppt-hairline) solid var(--ppt-line-3);
      }
      .ppt-history-title{font-size:var(--ppt-fs-13);line-height:var(--ppt-lh-13);font-weight:500;color:var(--ppt-ink)}
      .ppt-history-head-meta{font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-3)}
      .ppt-history-error{
        flex:none;display:flex;align-items:flex-start;gap:8px;
        padding:8px 12px;font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-err);
        border-bottom:var(--ppt-hairline) solid var(--ppt-line-3);
      }
      .ppt-history-hint{flex:none;padding:10px 12px;font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-3)}
      .ppt-history-preview{
        flex:none;display:flex;flex-direction:column;gap:6px;padding:10px 12px;
        border-bottom:var(--ppt-hairline) solid var(--ppt-line-3);
      }
      .ppt-history-preview-label{font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-2)}
      .ppt-history-pptd{
        width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:var(--ppt-r-xs);
        background:var(--ppt-bg-stage);box-shadow:var(--ppt-elev-soft);
      }
      .ppt-history-pager{
        display:flex;align-items:center;justify-content:center;gap:6px;
        font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-2);
      }
      .ppt-history-warn,.ppt-history-loading{font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3)}
      .ppt-history-actions{display:flex}
      .ppt-history-actions .ppt-btn{flex:1 1 auto}
      .ppt-history-list{flex:1 1 auto;overflow-y:auto;padding:6px;display:flex;flex-direction:column;gap:2px}
      .ppt-history-row{
        display:flex;flex-direction:column;gap:2px;text-align:left;
        padding:6px 8px;border:0;border-radius:var(--ppt-r-sm);cursor:pointer;
        background:transparent;color:var(--ppt-ink);
        transition:background-color var(--ppt-dur-fast) var(--ppt-ease);
      }
      @media (hover:hover){ .ppt-history-row:hover{background:var(--ppt-hover)} }
      .ppt-history-row-on,.ppt-history-row-on:hover{background:var(--ppt-active)}
      .ppt-history-rev{display:flex;align-items:center;gap:6px;font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);font-weight:500}
      /* 时间与版本号同一行（右对齐成列），一行只放两行信息：版本号 + 操作摘要 */
      .ppt-history-time{flex:none;font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);font-weight:400;color:var(--ppt-ink-3)}
      .ppt-history-ops{
        font-family:var(--ppt-mono);font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-2);
        overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
      }

      /* ── 18. 空态 / 载入 / 错误 ── */
      .ppt-blank{
        flex:1 1 auto;display:flex;align-items:center;justify-content:center;
        min-height:0;padding:24px;background:var(--ppt-bg-stage);
      }
      .ppt-blank-card{
        display:flex;flex-direction:column;align-items:center;gap:8px;
        width:100%;max-width:320px;padding:24px 20px;text-align:center;
        background:var(--ppt-bg);border-radius:var(--ppt-r-lg);
        box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-2),var(--ppt-shadow-1);
      }
      .ppt-brand{display:flex;align-items:center;gap:8px;font-size:var(--ppt-fs-14);line-height:var(--ppt-lh-14);font-weight:600;color:var(--ppt-ink)}
      .ppt-blank-title{font-size:var(--ppt-fs-14);line-height:var(--ppt-lh-14);font-weight:500;color:var(--ppt-ink)}
      .ppt-blank-desc{font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-2)}
      .ppt-blank-desc strong{font-weight:500;color:var(--ppt-ink)}
      .ppt-actions-row{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-top:4px}
      .ppt-projlist{display:flex;flex-direction:column;width:100%;gap:4px;margin-top:6px}
      .ppt-projrow{
        display:flex;flex-direction:column;gap:2px;align-items:stretch;text-align:left;
        padding:8px 10px;border:0;border-radius:var(--ppt-r-sm);cursor:pointer;
        background:transparent;color:var(--ppt-ink);
        box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-2);
        transition:background-color var(--ppt-dur-fast) var(--ppt-ease);
      }
      @media (hover:hover){ .ppt-projrow:hover{background:var(--ppt-hover)} }
      .ppt-projrow[data-active="true"]{background:var(--ppt-active)}
      .ppt-projrow-title{
        display:flex;align-items:center;gap:6px;min-width:0;
        font-size:var(--ppt-fs-13);line-height:var(--ppt-lh-13);font-weight:500;
        overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
      }
      .ppt-projrow-meta{display:flex;align-items:center;gap:6px;font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3)}
      .ppt-sweep{width:120px;height:2px;border-radius:999px;overflow:hidden;background:var(--ppt-bg-skeleton)}
      .ppt-sweep::before{content:'';display:block;height:100%;width:40%;background:var(--ppt-accent);animation:ppt-sweep 1.2s var(--ppt-ease) infinite}
      @keyframes ppt-sweep{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}
      @keyframes ppt-pulse{0%,100%{opacity:1}50%{opacity:.45}}

      /* ── 19. 诊断（宿主自检，默认收起）── */
      .ppt-selfcheck{flex:none;background:var(--ppt-bg-raised);border-bottom:var(--ppt-hairline) solid var(--ppt-line-3)}
      .ppt-selfcheck-bar{display:flex;align-items:center;flex-wrap:wrap;gap:4px;padding:8px 12px 4px}
      .ppt-selfcheck-hint{
        flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
        font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-3);
      }
      .ppt-selfcheck .ppt-sheet{border-bottom:0;max-height:240px}

      /* ── 20. 标签页 chip 的品牌标 ── */
      .ppt-title-label{display:inline-flex;align-items:center;gap:5px}
      .ppt-title-glyph{flex:none}

      /* ── 21. 减弱动效（宿主全局关动画时同步）── */
      @media (prefers-reduced-motion:reduce){
        .ppt-root *,.ppt-root *::before,.ppt-root *::after{
          animation-duration:.01ms !important;animation-iteration-count:1 !important;
          transition-duration:.01ms !important;
        }
      }
      `;
      function ensureStyles(doc = document) {
        const selector = `style[data-plugin-css=${JSON.stringify(STYLE_TAG_ID)}]`;
        if (doc.querySelector(selector)) return () => {
        };
        const tag = doc.createElement("style");
        tag.dataset.plugin = "deck-craft-studio";
        tag.dataset.pluginCss = STYLE_TAG_ID;
        tag.textContent = CSS;
        doc.head.appendChild(tag);
        return () => tag.remove();
      }

      // client/index.tsx
      var name = "deck-craft-studio";
      var inject = ["slots", "sessions"];
      var TAB_ID = "deck-craft-studio";
      var TAB_KIND = "deck";
      var POLL_MS = 3e3;
      function pick(injected, key) {
        if (!injected) return void 0;
        try {
          if (typeof injected.get === "function") {
            const value = injected.get(key);
            if (value !== void 0) return value;
          }
        } catch {
        }
        return injected[key];
      }
      function service2(ctx, key) {
        try {
          return typeof ctx.get === "function" ? ctx.get(key) : void 0;
        } catch {
          return void 0;
        }
      }
      function currentSessionId(ctx, readMounted) {
        try {
          const sessions = service2(ctx, "sessions");
          const snapshot = sessions?.list?.getSnapshot?.();
          if (snapshot?.current) return snapshot.current;
          const mounted = readMounted?.() || null;
          if (mounted) return mounted;
          if (Array.isArray(snapshot?.ids) && snapshot.ids.length === 1) return snapshot.ids[0];
          return null;
        } catch {
          return null;
        }
      }
      function apply(ctx) {
        const stores = /* @__PURE__ */ new Map();
        const disposeStyles = ensureStyles();
        ctx.effect(() => () => disposeStyles(), "deck-craft-studio: 面板样式");
        let getMountedSession = null;
        const readMounted = () => {
          try {
            return getMountedSession ? getMountedSession() : null;
          } catch {
            return null;
          }
        };
        const storeFor = (sessionId) => {
          let store = stores.get(sessionId);
          if (!store) {
            store = createPptStore(sessionId);
            stores.set(sessionId, store);
          }
          return store;
        };
        function PanelHost(props) {
          const sessionId = props?.sessionId || currentSessionId(ctx, readMounted);
          const store = React15.useMemo(() => sessionId ? storeFor(sessionId) : null, [sessionId]);
          const propsRef = React15.useRef(props);
          propsRef.current = props;
          const bridge = React15.useMemo(
            () => sessionId ? createHostBridge(ctx, sessionId, () => propsRef.current) : null,
            [sessionId]
          );
          if (!sessionId || !store) {
            return React15.createElement("div", { className: "ppt-root" }, "DeckCraft：拿不到当前会话，请在一个会话里打开。");
          }
          return React15.createElement(SkeletonPanel, { store, bridge });
        }
        let openOfficial = null;
        const openPanel = () => {
          if (!openOfficial) throw new Error("官方右侧栏尚未就绪");
          openOfficial();
        };
        let tabOpenedWarned = false;
        const openIfRequested = (sessionId, key) => {
          try {
            openPanel?.();
          } catch (error) {
            console.warn("[deck-craft-studio] 打开面板失败，下一次轮询会重试：", error);
            return false;
          }
          storeFor(sessionId);
          void api.tabOpened(sessionId, key).catch((error) => {
            if (tabOpenedWarned) return;
            tabOpenedWarned = true;
            console.warn("[deck-craft-studio] 通知宿主 tab-opened 失败（只报这一次）：", error);
          });
          return true;
        };
        let seatHandle = null;
        try {
          seatHandle = ctx.inject(["sidebarRightTabs", "sidebarRight"], (injected) => {
            const tabs = pick(injected, "sidebarRightTabs");
            const sidebarRight = pick(injected, "sidebarRight");
            getMountedSession = () => {
              try {
                return sidebarRight?.mounted?.getSnapshot?.() || null;
              } catch {
                return null;
              }
            };
            if (!tabs || typeof tabs.register !== "function") return;
            const disposers = [];
            disposers.push(
              tabs.register({
                id: TAB_ID,
                kind: TAB_KIND,
                priority: "extension",
                title: () => "DeckCraft 工作台",
                guide: [
                  {
                    // guide 条目契约要求稳定 id：注册时的唯一性检查与渲染 key 都按它走。
                    id: "workbench",
                    order: 40,
                    title: () => "DeckCraft 工作台",
                    description: () => "创建 / 逆向导入 / 编辑 / 动效审计 / 导出 .pptx；所见即所得",
                    // 不给 icon 的话，新标签页的引导列表画一个默认的立方体占位。
                    icon: PptMark
                  }
                ]
              })
            );
            const slots = ctx.slots;
            if (slots && typeof slots.inject === "function") {
              disposers.push(
                slots.inject(
                  "sidebar.right.pane.tab",
                  () => slots.register({ name: "sidebar.right.pane.tab", key: TAB_ID }, PanelHost)
                )
              );
              disposers.push(
                slots.inject(
                  "sidebar.right.pane.tab.title",
                  () => slots.register({ name: "sidebar.right.pane.tab.title", key: TAB_ID }, Title)
                )
              );
            }
            if (sidebarRight && typeof sidebarRight.openTab === "function") {
              openOfficial = () => sidebarRight.openTab(TAB_KIND);
            }
            const dispose = () => {
              for (const off of disposers.reverse()) {
                try {
                  off();
                } catch {
                }
              }
              openOfficial = null;
              getMountedSession = null;
            };
            return dispose;
          });
        } catch (error) {
          console.warn("[deck-craft-studio] 官方右侧栏席位注入失败：", error);
        }
        ctx.effect(() => {
          let stopped = false;
          let warned = false;
          const seenSessions = /* @__PURE__ */ new Set();
          const tick = async () => {
            if (stopped || typeof document !== "undefined" && document.visibilityState === "hidden") return;
            const sessionId = currentSessionId(ctx, readMounted);
            if (!sessionId) return;
            try {
              const st = await api.state(sessionId);
              warned = false;
              const reqs = Array.isArray(st.openRequests) ? st.openRequests : [];
              for (const req of reqs) {
                if (req && req.key) openIfRequested(sessionId, req.key);
              }
              const firstPoll = !seenSessions.has(sessionId);
              seenSessions.add(sessionId);
              const store = stores.get(sessionId);
              if (store) {
                const status = store.getSnapshot().status;
                if (firstPoll && (status === "ready" || status === "empty")) return;
                await store.actions.applyPoll(st);
              }
            } catch (error) {
              if (!warned) {
                warned = true;
                console.warn("[deck-craft-studio] 轮询失败（宿主路由可能尚未就绪）：", error);
              }
            }
          };
          const timer = setInterval(() => void tick(), POLL_MS);
          void tick();
          return async () => {
            stopped = true;
            clearInterval(timer);
            try {
              await seatHandle?.dispose?.();
            } catch {
            }
            for (const store of stores.values()) store.dispose();
            stores.clear();
          };
        }, "deck-craft-studio: 轮询与生命周期");
      }

    return module.exports;
  },
});
