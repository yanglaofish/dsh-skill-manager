/**
 * dsh-skill-manager — web client half.
 *
 * Registers a "技能管理" settings page listing every skill found in the
 * active + disabled skill directories, with per-skill actions:
 *   - view / edit content (frontmatter + body) inline
 *   - enable / disable (move between skills/ and skills-disabled/)
 *   - delete (permanent)
 *   - import a skill .zip (must contain a root SKILL.md with a kebab-case
 *     `name` in its frontmatter)
 *
 * All data flows through the same-origin /skill-manager/api endpoints served
 * by the host half.
 */
window.__ModuleLoader__.load({
	id: "@yanglaofish/dsh-skill-manager",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		const { useEffect, useState, useCallback, useRef } = react;
		// dsh's own GFM renderer (seed word): full CommonMark + tables + TeX
		// math (KaTeX) + syntax-highlighted code fences, raw HTML disabled.
		// Used to render .md files in the file browser's view (non-edit) state.
		// Resolved defensively: when the package is absent from the client
		// module table (desktop builds have differed here) `require` throws or
		// yields a namespace without MarkdownText, and an undefined component
		// reaching createElement throws "Element type is invalid" DURING RENDER
		// — which unmounts the whole panel tree and looks like a crash. Probe
		// once, fall back to a plain <pre> viewer instead.
		const primitives = (() => {
			try { return require("@deepseek-ai/dsh-client-ui-primitives") ?? null; } catch { return null; }
		})();
		// DSH 0.2 的 MarkdownText 经 memo 包装，是合法组件对象而非普通函数。
		const markdownComponent = primitives?.MarkdownText;
		const MarkdownText = typeof markdownComponent === "function"
			|| (markdownComponent && [Symbol.for("react.memo"), Symbol.for("react.forward_ref")].includes(markdownComponent.$$typeof))
			? markdownComponent : null;

		const API = "/skill-manager/api";
		// 两个管理入口与会话面板共用变更通知；订阅随组件卸载清理。
		const skillChangeListeners = new Set();
		function subscribeSkillChanges(listener) {
			skillChangeListeners.add(listener);
			return () => skillChangeListeners.delete(listener);
		}

		// deepseek-ai/deepseek-harness#9401: ui-skill keeps its catalog in a
		// closure. Only the reviewed builds register invalidate(sessionId) as
		// their preset listener. Never emit a preset, plugin or reset event.
		function refreshSessionCandidates(ctx, { path, sessionId }) {
			if (path !== "/session/set" && path !== "/session/package") return;
			if (typeof sessionId !== "string" || !sessionId) return;
			const version = ctx.get?.("modules")?.manifest?.release?.version;
			if (version !== "0.4.0-rc.2" && version !== "0.4.1-alpha.1") return;
			const remote = ctx.get("remote");
			const filter = ctx.constructor?.filter;
			if (typeof remote?.$on !== "function" || typeof filter !== "symbol" || !ctx.events?.dispatch) return;
			const uiSkill = require("@deepseek-ai/dsh-client-ui-skill");
			const runtime = ctx.registry?.get(uiSkill);
			if (!runtime || runtime.callback !== uiSkill?.apply) return;

			// The gateway scopes event keys to this client. Observe just our own
			// synchronous subscription and remove both listeners before lookup.
			const event = "agent-preset/selected";
			let key;
			const stop = ctx.on("internal/listener", function (name) {
				if (this?.fiber === ctx.fiber && typeof name === "string" && name.endsWith("/" + event)) key = name;
			});
			try {
				const off = remote.$on(event, () => {});
				off();
			} finally { stop(); }
			if (!key) return;

			// Cordis dispatch returns callbacks without invoking them. Global
			// hooks bypass the filter, so check both counts before proceeding.
			let matched = 0;
			const target = { [filter](other) {
				if (other.fiber?.runtime !== runtime) return false;
				matched++;
				return true;
			} };
			const callbacks = ctx.events.dispatch("emit", [target, key]);
			if (matched === 1 && callbacks.length === 1) callbacks[0](sessionId);
		}

		function useSkillChanges(listener, owner) {
			const current = useRef(listener);
			current.current = listener;
			useEffect(() => subscribeSkillChanges((change) => {
				if (!owner || change.owner !== owner) current.current(change);
			}), [owner]);
		}

		// Render-fault containment. React unmounts up to the nearest error
		// boundary when a render throws, so without one a single bad subtree
		// (an unfamiliar host payload, a markdown render failure) takes the
		// entire settings surface down with it. Each slot entry point is
		// wrapped, so a fault degrades to this panel only.
		class PanelBoundary extends react.Component {
			constructor(props) { super(props); this.state = { error: null }; }
			static getDerivedStateFromError(error) { return { error }; }
			componentDidCatch(error, info) {
				try { console.error("[skill-manager] render error:", error, info?.componentStack ?? ""); } catch { /* console unavailable */ }
			}
			render() {
				if (this.state.error) {
					if (this.props.fallback) return this.props.fallback;
					return react.createElement("div", { className: "dskm" },
						react.createElement("div", { className: "dskm_errblock" },
							"技能管理面板渲染出错：" + String(this.state.error?.message ?? this.state.error)),
						react.createElement("button", {
							className: "dskm_btn",
							style: { alignSelf: "flex-start" },
							onClick: () => this.setState({ error: null }),
						}, "重试渲染")
					);
				}
				return this.props.children;
			}
		}

		// Shared async wrapper: flip the busy flag on/off, clear the notice,
		// surface any uncaught error as a notice. Every async handler uses it so
		// the try/catch/finally boilerplate lives in exactly one place.
		const withBusy = async (setBusy, setNotice, fn) => {
			setBusy(true);
			setNotice("");
			try {
				return await fn();
			} catch (e) {
				setNotice(String(e));
			} finally {
				setBusy(false);
			}
		};

		const css =
			".dskm{display:flex;flex-direction:column;gap:12px;padding:4px 0}" +
			".dskm_h{display:flex;align-items:center;justify-content:space-between;gap:8px}" +
			".dskm_hbtn{flex:none}" +
			".dskm_row{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-specific-tip)}" +
			".dskm_ws{display:flex;flex-direction:column;gap:8px;container:dskm-list / inline-size;min-width:0}" +
			".dskm_wsbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}" +
			".dskm_wsrow{margin:2px 0 8px;padding:6px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-specific-tip)}" +
			".dskm_wshead{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:22px}" +
			".dskm_mode{flex:none;font-size:11px;line-height:20px;padding:0 10px;border-radius:20px;font-weight:700;white-space:nowrap;letter-spacing:.2px;user-select:none}" +
			".dskm_mode_follow{background:#2563eb;color:#fff;border:1px solid #60a5fa;text-shadow:0 1px 2px rgba(0,0,0,.35)}" +
			".dskm_mode_pin{background:#f59e0b;color:#1f2937;border:1px solid #fbbf24;text-shadow:none;font-weight:800}" +
			".dskm_followbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}" +
			".dskm_followbtn{flex:none;font-size:11px;line-height:20px;padding:2px 10px;border-radius:14px;font-weight:600;border-color:rgba(96,165,250,.6);color:#93c5fd}" +
			".dskm_followbtn:hover{background:rgba(59,130,246,.18);border-color:#60a5fa}" +
			".dskm_wsrow .dskm_select{flex:1;min-width:0}" +
			".dskm_input{flex:1 1 220px;min-width:160px;font-size:12px;line-height:16px;padding:5px 9px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-specific-input-major);color:var(--dsw-alias-label-primary)}" +
			".dskm_layers{display:flex;flex-direction:column;gap:4px}" +
			".dskm_acts{display:flex;align-items:center;gap:6px;flex:none}" +
			".dskm_dot{flex:none;width:9px;height:9px;border-radius:50%;border:1.5px solid var(--dsw-alias-label-tertiary);box-sizing:border-box;background:transparent}" +
			".dskm_dot_on{background:#10b981;border-color:#10b981;box-shadow:0 0 0 1px rgba(16,185,129,.25)}" +
			".dskm_tag{flex:none;font-size:10px;line-height:14px;padding:0 6px;border-radius:999px;font-weight:600}" +
			".dskm_tag_gl{color:#1d4ed8;background:rgba(59,130,246,.15)}" +
			".dskm_tag_ws{color:#0c7a3d;background:rgba(16,185,129,.14)}" +
			".dskm_tag_preset{color:#6d28d9;background:rgba(139,92,246,.16)}" +
			".dskm_tag_sess{color:#b45309;background:rgba(245,158,11,.16)}" +
			".dskm_tag_warn{color:#b91c1c;background:rgba(239,68,68,.16);cursor:help;border:1px solid rgba(239,68,68,.28)}" +
			".dskm_legend{font-size:11px;color:var(--dsw-alias-label-caption);padding:2px 2px 0}" +
			".dskm_check{display:flex;align-items:center;gap:6px;margin:2px 0;font-size:12px;cursor:pointer}" +
			".dskm_check input{accent-color:var(--dsw-alias-brand-primary)}" +
			".dskm_sect{font-size:12px;font-weight:700;color:var(--dsw-alias-label-primary);padding:8px 2px 4px;border-top:1px solid var(--dsw-alias-border-l1);margin-top:4px}" +
			".dskm_dock{display:flex;flex-direction:column;gap:6px;width:100%}" +
			".dskm_dockbtn{display:inline-flex;align-items:center;gap:6px;font-size:12px;line-height:16px;padding:4px 12px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-specific-tip);color:var(--dsw-alias-label-primary);cursor:pointer;align-self:flex-start}" +
			".dskm_dockbtn:hover{background:var(--dsw-alias-interactive-bg-hover)}" +
			".dskm_stat_total{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}" +
			".dskm_tabs{display:flex;gap:2px;border-bottom:1px solid var(--dsw-alias-border-l1);margin-bottom:8px}" +
			".dskm_tab{font-size:12px;line-height:16px;padding:6px 14px;border:none;background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer;border-bottom:2px solid transparent}" +
			".dskm_tab:hover{color:var(--dsw-alias-label-primary)}" +
			".dskm_tab_on{color:var(--dsw-alias-label-primary);border-bottom-color:var(--dsw-alias-brand-primary);font-weight:600}" +
			".dskm_badge{flex:none;font-size:11px;line-height:16px;padding:0 8px;border-radius:999px;font-weight:600}" +
			".dskm_on{color:#0c7a3d;background:rgba(16,185,129,.14)}" +
			".dskm_off{color:#b45309;background:rgba(245,158,11,.16)}" +
			".dskm_name{font-weight:600;font-size:13px;line-height:18px}" +
			".dskm_desc{font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary);margin-top:2px;word-break:break-all}" +
			".dskm_acts{display:flex;gap:6px;margin-left:auto;flex:none}" +
			".dskm_btn{font-size:12px;line-height:16px;padding:3px 9px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);cursor:pointer;white-space:nowrap}" +
		".dskm_btn:disabled{opacity:.6;cursor:not-allowed}" +
			".dskm_btn:hover{background:var(--dsw-alias-interactive-bg-hover)}" +
			".dskm_danger{color:#dc2626}" +
			".dskm_edit{display:flex;flex-direction:column;gap:8px;margin-top:8px}" +
			".dskm_edit textarea{width:100%;min-height:220px;resize:vertical;font-family:ui-monospace,Consolas,monospace;font-size:12px;line-height:17px;padding:8px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-specific-input-major);color:var(--dsw-alias-label-primary);box-sizing:border-box}" +
			".dskm_empty{font-size:12px;color:var(--dsw-alias-label-caption);padding:16px 0;text-align:center}" +
			".dskm_errblock{white-space:pre-wrap;color:#dc2626;border:1px solid rgba(220,38,38,.3);background:rgba(220,38,38,.08);border-radius:8px;padding:8px 10px;margin:6px 0;font-size:12px;line-height:18px}" +
			".dskm_search{display:flex;gap:6px;margin-bottom:8px;align-items:center}" +
			".dskm_search .dskm_input{flex:1;min-width:0}" +
			".dskm_search .dskm_viewbar{margin-left:auto}" +
			".dskm_snip{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);margin-top:4px;background:var(--dsw-alias-interactive-bg-hover);border-radius:6px;padding:4px 8px;font-family:ui-monospace,Consolas,monospace;word-break:break-all}" +
			".dskm_pager{display:flex;align-items:center;justify-content:center;gap:10px;padding:10px 0 2px}" +
		// Host-wrap alignment: inside the conversation transcript column the
		// width handles resize --dsh-chat-content-width; tracking it keeps the
		// panel body aligned with those handles so dragging resizes the panel.
		// box-sizing:border-box keeps the full column width (padding included)
		// within the tracked width, matching how the host sizes its transcript.
		".dskm_ws_col{box-sizing:border-box;width:var(--dsh-chat-content-width,100%);max-width:100%;margin:0 auto}" +
		// overwrite-confirm card (directory import colliding with library names)
		".dskm_importconfirm{margin:10px 0;padding:12px 14px;border:1px solid var(--dsw-alias-brand-primary);background:var(--dsw-alias-interactive-bg-hover)}" +
		".dskm_importconf_title{font-size:13px;line-height:18px;font-weight:600;color:var(--dsw-alias-label-primary)}" +
		".dskm_importconf_list{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 2px}" +
		".dskm_importconf_btns{display:flex;gap:8px;align-items:center;flex-wrap:wrap}" +
		".dskm_badge{padding:2px 8px;border-radius:10px;font-size:11px;line-height:16px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);white-space:nowrap}" +
		// 管理页面统一样式；不影响会话里的快速勾选面板。
		".dskm_manager{container-type:inline-size;box-sizing:border-box;color:var(--dsw-alias-label-primary);gap:16px;min-width:0;width:100%;font-family:inherit}" +
		".dskm_panel{height:100%;min-height:0;overflow-y:auto;padding:28px max(28px,calc((100% - 1120px)/2));background:var(--dsw-alias-bg-base)}" +
		".dskm_settings{padding:8px 0;gap:16px}" +
		".dskm_manager>*{flex-shrink:0}.dskm_manager .dskm_h{align-items:flex-start;flex-wrap:wrap;gap:16px}" +
		".dskm_heading{min-width:0;flex:1}.dskm_title{font-size:24px;line-height:32px;font-weight:650;margin:0;letter-spacing:-.4px}" +
		".dskm_settings .dskm_title{font-size:19px;line-height:26px}.dskm_subtitle{margin:6px 0 0;font-size:13px;line-height:21px;color:var(--dsw-alias-label-secondary)}" +
		".dskm_headeractions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:3px}" +
		".dskm_manager .dskm_btn{font-family:inherit;line-height:20px;padding:5px 12px;border-radius:8px;transition:background .12s}" +
		// 顶部两个操作使用同一套样式，避免 button 与文件选择 label 的默认外观不同。
		".dskm_manager .dskm_headeractions .dskm_btn{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;height:34px;padding:6px 12px;font-size:13px;line-height:20px;font-weight:400;border:1px solid var(--dsw-alias-border-l2,#d7d9df);background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#0f1115)}" +
		".dskm_manager .dskm_headeractions .dskm_btn:hover{background:var(--dsw-alias-interactive-bg-hover-solid,#f5f6f8)}.dskm_manager .dskm_headeractions .dskm_btn:disabled,.dskm_manager .dskm_primary:has(input:disabled){opacity:.55;cursor:not-allowed}" +
		".dskm_manager .dskm_headeractions .dskm_btn:focus-visible,.dskm_manager .dskm_primary:focus-within{outline:2px solid var(--dsw-alias-brand-primary,#0f1115);outline-offset:3px}.dskm_fileinput{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden}" +
		".dskm_count{margin-left:8px;font-size:12px;font-weight:400;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-tertiary)}" +
		".dskm_manager .dskm_tabs{gap:20px;margin:0}.dskm_manager .dskm_tab{font-family:inherit;font-size:13px;padding:10px 2px 12px}" +
		".dskm_manager .dskm_search{margin:0;gap:10px;flex-wrap:wrap}.dskm_manager .dskm_input{font-family:inherit;font-size:13px;line-height:20px;padding:9px 12px;border-radius:8px;box-sizing:border-box}" +
		".dskm_manager .dskm_input:focus-visible,.dskm_manager button:focus-visible,.dskm_manager [role=button]:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}" +
		".dskm_manager .dskm_legend{font-size:12px;line-height:19px}" +
		".dskm_manager .dskm_ws{gap:12px}.dskm_manager .dskm_pager{flex-wrap:wrap}" +
		".dskm_manager .dskm_tag:not(.dskm_tag_warn),.dskm_ws_col .dskm_tag:not(.dskm_tag_warn){color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-interactive-bg-hover);font-weight:400;border-radius:5px;padding:2px 6px}" +
		".dskm_manager .dskm_danger{color:var(--dsw-alias-label-tertiary);border-color:transparent}.dskm_manager .dskm_danger:hover{color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-interactive-bg-hover-danger)}" +
		".dskm_manager .dskm_layers{gap:0}" +
		".dskm_manager .dskm_empty{padding:52px 16px;border:1px dashed var(--dsw-alias-border-l1);border-radius:12px;font-size:13px;line-height:22px}.dskm_notice{font-size:13px;line-height:21px;padding:10px 12px;background:var(--dsw-alias-interactive-bg-hover);border-radius:8px;overflow-wrap:anywhere}" +
		"@container (max-width:520px){.dskm_manager .dskm_h{gap:12px}.dskm_manager .dskm_headeractions{width:100%}.dskm_manager .dskm_search .dskm_input{flex-basis:100%}.dskm_manager .dskm_search .dskm_viewbar{margin-left:0}}" +
		`
		/* The same list is mounted in the library, settings and the session column. */
		.dskm_manager .dskm_layers[aria-busy]{gap:8px}
		.dskm_grid{display:grid;gap:12px;min-width:0;align-items:stretch}
		.dskm_g2{grid-template-columns:repeat(2,minmax(0,1fr))}
		.dskm_g4{grid-template-columns:repeat(4,minmax(0,1fr))}
		.dskm_viewbar{display:inline-flex;align-items:center;flex:none;gap:2px;padding:3px;border-radius:10px;background:var(--dsw-specific-selector)}
		.dskm_viewbtn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:5px 10px;border:1px solid transparent;border-radius:7px;font:inherit;font-size:12px;line-height:18px;white-space:nowrap;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
		.dskm_viewbtn:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}
		.dskm_viewbtn_on,.dskm_viewbtn_on:hover{background:var(--dsw-alias-button-elevated-fill);border-color:var(--dsw-alias-border-l1);box-shadow:var(--dsw-shadow-lv1);color:var(--dsw-alias-label-primary)}
		.dskm_icon{display:block;flex:none;pointer-events:none}
		.dskm_card{display:flex;flex-direction:column;min-width:0;gap:8px;box-sizing:border-box;padding:15px 16px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md,12px)}
		/* Only workspace and session cards carry aria-pressed. Library items stay neutral. */
		.dskm_card{color:var(--dsw-alias-label-primary);transition:opacity .12s,background .12s,border-color .12s}
		.dskm_card[aria-pressed]{cursor:pointer}
		.dskm_card[aria-pressed=true]{background:rgba(16,185,129,.09);border-color:rgba(16,185,129,.25)}
		.dskm_card[aria-pressed=true]:hover{background:rgba(16,185,129,.14)}
		.dskm_card[aria-pressed=false]{opacity:.45;filter:grayscale(.55);border-color:var(--dsw-alias-border-l2);background:transparent}
		.dskm_card[aria-pressed=false]:hover{opacity:.85;filter:grayscale(.25);background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l1)}
		.dskm_card_static{background:transparent}
		.dskm_card_open{cursor:pointer}
		.dskm_card_open:not(.dskm_card_dis):hover{background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l1)}
		.dskm_card_open .dskm_cardname{appearance:none;font-family:inherit;text-align:left;background:transparent;cursor:inherit;padding:0;border:0}
		.dskm_card_open:has(.dskm_cardname:focus-visible){outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
		.dskm_manager .dskm_card_open .dskm_cardname:focus-visible{outline:none}
		.dskm_manager .dskm_cardhead .dskm_danger{display:inline-flex;flex:none;margin:-3px -3px -3px auto;padding:4px}
		.dskm_card_static .dskm_carddesc{color:var(--dsw-alias-label-tertiary)}
		.dskm_card.dskm_card_dis{cursor:default;opacity:.6}
		.dskm_card[role=button]:focus-visible,.dskm_viewbtn:focus-visible,.dskm_ftnode:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
		.dskm_cardhead{display:flex;align-items:center;gap:8px;min-width:0;color:var(--dsw-alias-label-secondary)}
		.dskm_cardname,.dskm_ftname,.dskm_ftpath,.dskm_mtitle{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary)}
		.dskm_cardname{font-size:14px;font-weight:600;line-height:20px}
		.dskm_carddesc{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;flex:none;max-height:2lh;overflow:hidden;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px}
		.dskm_cardtag{display:flex;gap:4px;align-items:center;min-width:0;flex-wrap:wrap;margin-top:auto}
		.dskm_cardtag .dskm_tag{max-width:100%;box-sizing:border-box;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
		.dskm_g4 .dskm_card,.dskm_ws_col .dskm_card{padding:13px;gap:7px}
		.dskm_g4 .dskm_cardname,.dskm_ws_col .dskm_cardname{font-size:13px}
		.dskm_g4 .dskm_carddesc,.dskm_ws_col .dskm_carddesc{font-size:12px;line-height:18px}
		.dskm_ws_col .dskm_search{flex-wrap:wrap}
		.dskm_ws_col .dskm_search .dskm_input{min-width:140px}
		.dskm_search .dskm_filterbtn,.dskm_pkgbar .dskm_filterbtn{display:inline-flex;align-items:center;justify-content:center;gap:7px;flex:0 0 auto;box-sizing:border-box;cursor:pointer;height:34px;padding:0 10px;font:inherit;font-size:13px;line-height:18px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:8px}
		.dskm_manager .dskm_search .dskm_filterbtn{height:40px}
		.dskm_filterbtn:is(:hover,[aria-expanded=true]),.dskm_filterrow:hover,.dskm_filterreset:enabled:hover{background:var(--dsw-alias-interactive-bg-hover)}
		.dskm_filterbtn[aria-expanded=true] .dskm_icon:last-child{transform:rotate(180deg)}
		.dskm_filtercount{display:inline-grid;place-items:center;box-sizing:border-box;min-width:18px;height:18px;padding:0 5px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);border-radius:10px;font-size:11px;line-height:16px;font-variant-numeric:tabular-nums}
		.dskm_filterbtn[data-active=true] .dskm_filtercount{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base)}
		.dskm_filtermenu{position:fixed;inset:auto;margin:0;padding:0;box-sizing:border-box;width:min(276px,calc(100vw - 24px));z-index:10000;overflow:hidden;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;box-shadow:0 4px 12px #0000000a,0 12px 38px #0000001a;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px}
		.dskm_filterhead{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 9px 9px 15px;border-bottom:1px solid var(--dsw-alias-border-l1);font-weight:500}
		.dskm_filterreset{cursor:pointer;border:none;background:none;font:inherit;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);border-radius:6px;padding:4px 7px}
		.dskm_filterreset:disabled{opacity:.55;cursor:default}
		.dskm_filterscroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable;max-height:302px;padding:0 3px 0 7px}
		.dskm_filtermenu .dskm_filterscroll::-webkit-scrollbar{width:8px}
		.dskm_filtermenu .dskm_filterscroll::-webkit-scrollbar-thumb{background:var(--dsw-alias-label-tertiary,#969ca6);border-radius:8px;border:2px solid var(--dsw-alias-bg-base)}
		.dskm_filterbtn:focus:not(:focus-visible){outline:none}
		.dskm_filtergroup{padding:6px 0}
		.dskm_filtergroup+.dskm_filtergroup{border-top:1px solid var(--dsw-alias-border-l1)}
		.dskm_filterlabel{display:flex;align-items:center;justify-content:space-between;padding:3px 8px 4px;font-size:12px;color:var(--dsw-alias-label-secondary)}
		.dskm_filterrow{display:flex;align-items:center;gap:10px;padding:7px 8px;cursor:pointer;min-width:0;line-height:20px;border-radius:7px;text-align:left}
		.dskm_filterrow span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
		.dskm_filterrow input[type=checkbox]{appearance:auto;accent-color:var(--dsw-alias-label-primary);width:15px;height:15px;flex:none;margin:0;cursor:pointer}
		.dskm_filterrow:focus-within{outline:1px solid var(--dsw-alias-border-l2);outline-offset:-1px}
		.dskm_ws_col .dskm_grid{margin:4px 0;gap:8px}
		@container dskm-list (max-width:760px){
		  .dskm_grid{gap:8px}
		  .dskm_g4 .dskm_card{padding:10px;gap:6px}
		  .dskm_g4 .dskm_cardhead{gap:5px}
		  .dskm_g4 .dskm_cardhead>.dskm_icon{display:none}
		}
		@container dskm-list (max-width:503px){
		  .dskm_grid{overflow-x:auto;overscroll-behavior-x:contain;gap:6px}
		  .dskm_g2{grid-template-columns:repeat(2,minmax(124px,1fr))}
		  .dskm_g4{grid-template-columns:repeat(4,minmax(80px,1fr))}
		  .dskm_g4 .dskm_card{padding:8px 6px}
		  .dskm_g4 .dskm_cardhead{align-items:flex-start;min-height:34px}
		  .dskm_g4 .dskm_cardhead .dskm_dot{margin-top:4px}
		  .dskm_g4 .dskm_cardname{font-size:12px;line-height:17px;white-space:normal;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
		  .dskm_grid .dskm_card:focus-visible{outline-offset:-2px}
		  .dskm_g2 .dskm_card{padding:10px;gap:6px}
		  .dskm_g2 .dskm_cardhead>.dskm_icon{display:none}
		}

		/* Native dialog stays above both the sidebar and the host's settings dialog. */
		dialog.dskm_mask{position:fixed;inset:0;margin:auto;box-sizing:border-box;padding:0;width:min(1040px,calc(100vw - 48px));max-width:none;max-height:calc(100dvh - 40px);border:0;border-radius:var(--dsw-radius-xl,20px);box-shadow:var(--dsw-shadow-lv3);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;overflow:hidden}
		.dskm_mask::backdrop{background:var(--dsw-alias-bg-mask-1)}
		.dskm_modal{container:dskm-detail / inline-size;display:flex;flex-direction:column;max-height:inherit;overflow:hidden}
		.dskm_mhead,.dskm_ftbar,.dskm_fileheading,.dskm_ftactions,.dskm_discard{display:flex;align-items:center;gap:8px}
		.dskm_mhead{padding:14px 18px;border-bottom:1px solid var(--dsw-alias-border-l2);flex:none}
		.dskm_mtitle{font-size:16px;line-height:24px;font-weight:600}
		.dskm_mhead>.dskm_icon,.dskm_dirty{color:var(--dsw-alias-label-secondary)}
		.dskm_dirty{font-size:12px;white-space:nowrap}
		.dskm_ftactions{margin-left:auto;flex:none}
		.dskm_modal .dskm_btn{display:inline-flex;justify-content:center;align-items:center;gap:6px;padding:5px 12px;line-height:20px;font-size:13px;background:transparent}
		.dskm_modal .dskm_btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
		.dskm_modal .dskm_iconbtn{padding:6px;border:0;min-width:30px;min-height:30px}
		.dskm_modal .dskm_savebtn{background:var(--dsw-alias-button-primary-fill);border-color:transparent;color:var(--dsw-alias-label-primary-foreground);font-weight:500}
		.dskm_modal .dskm_savebtn:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}
		.dskm_modal .dskm_close{margin-left:4px}
		.dskm_ftouter{display:flex;flex-direction:column;min-height:0;height:var(--dskm-height,68vh);overflow:hidden}
		.dskm_ftwrap{position:relative;display:flex;min-height:0;flex:1;overflow:hidden}
		.dskm_ftleft{box-sizing:border-box;flex:none;width:clamp(158px,var(--dskm-tree,222px),min(48%,100% - 330px));overflow:auto;overscroll-behavior:contain;padding:0 10px 14px;background:var(--dsw-specific-sidebar-fill);border-right:1px solid var(--dsw-alias-border-l2)}
		.dskm_fileheading{height:50px;justify-content:space-between;color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:500;padding-left:10px}
		.dskm_fileheading .dskm_iconbtn,.dskm_modal .dskm_filesbtn{display:none}
		.dskm_ftnode{box-sizing:border-box;width:100%;display:flex;align-items:center;gap:7px;cursor:pointer;padding:7px 8px;border:none;background:transparent;font:inherit;font-size:13px;line-height:18px;color:var(--dsw-alias-label-secondary);border-radius:8px;text-align:left;user-select:none;min-width:0;margin-bottom:2px}
		.dskm_ftnode:hover{background:var(--dsw-alias-interactive-bg-hover)}
		.dskm_ftnode.dskm_ftsel{background:var(--dsw-specific-sidebar-nav-item-active);color:var(--dsw-alias-label-primary);font-weight:500}
		.dskm_ftname{flex:1}
		.dskm_dragging{user-select:none}
		.dskm_resizer{width:8px;margin:0 -4px;cursor:col-resize;z-index:1;touch-action:none}
		.dskm_resizer:hover{background:var(--dsw-alias-interactive-bg-hover)}
		.dskm_resizery{display:flex;align-items:center;justify-content:center;flex:none;height:10px;cursor:row-resize;touch-action:none}
		.dskm_resizery::after{content:"";width:36px;height:3px;border-radius:3px;background:var(--dsw-alias-border-l3)}
		.dskm_resizery:hover::after{background:var(--dsw-alias-border-selected)}
		.dskm_ftright{flex:1;min-width:0;min-height:0;overflow:hidden;display:flex;flex-direction:column}
		.dskm_ftbar{justify-content:space-between;min-height:50px;box-sizing:border-box;padding:6px 20px;flex:none;border-bottom:1px solid var(--dsw-alias-border-l1)}
		.dskm_ftpath{flex:1;font-size:13px;font-weight:500}
		.dskm_ftbar .dskm_viewbtn{padding:3px 10px}
		.dskm_fview,.dskm_fta,.dskm_mdview{box-sizing:border-box;min-width:0;min-height:0;width:100%;flex:1;margin:0;padding:20px 28px;overflow:auto;overscroll-behavior:contain;color:var(--dsw-alias-label-primary);background:transparent;user-select:text}
		.dskm_fview,.dskm_fta,.dskm_meta pre{font-family:var(--ds-font-family-code,Consolas),monospace;font-size:13px;line-height:1.7;tab-size:4;white-space:pre-wrap;overflow-wrap:anywhere}
		.dskm_fta{resize:none;border:none;outline:none;caret-color:var(--dsw-alias-label-primary)}
		.dskm_fta:focus-visible{box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l2)}
		.dskm_mdview{font-size:14px;line-height:1.7;overflow-wrap:anywhere}
		.dskm_meta{margin:0 0 16px;font-size:12px;color:var(--dsw-alias-label-secondary)}
		.dskm_meta summary{cursor:pointer;width:fit-content}
		.dskm_meta pre{border-radius:8px;background:var(--dsw-alias-markdown-code-block);padding:12px;margin:8px 0 0}
		.dskm_modal .dskm_empty{border:0;padding:24px 8px;color:var(--dsw-alias-label-secondary)}
		.dskm_discard{flex:none;font-size:13px;padding:10px 16px;background:var(--dsw-specific-tip);flex-wrap:wrap}
		.dskm_discard span{margin-right:auto}
		.dskm_discard .dskm_danger{color:var(--dsw-alias-state-error-primary)}
		.dskm_modal .dskm_errblock{flex:none;max-height:20vh;overflow:auto;overflow-wrap:anywhere;margin:8px 14px}
		@container dskm-detail (max-width:680px){
		  .dskm_mhead{gap:6px;padding:10px 12px}
		  .dskm_mtitle{font-size:14px}
		  .dskm_mhead>.dskm_icon,.dskm_mhead .dskm_dirty,.dskm_resizer,.dskm_resizery,.dskm_ftleft{display:none}
		  .dskm_mhead .dskm_btn{padding:4px 8px}
		  .dskm_ftactions{gap:4px}
		  .dskm_mhead .dskm_close{margin-left:0;padding:5px}
		  .dskm_fileheading .dskm_iconbtn,.dskm_modal .dskm_filesbtn{display:inline-flex}
		  .dskm_ftwrap.dskm_files_open .dskm_ftleft{display:block;width:100%;border:0}
		  .dskm_ftwrap.dskm_files_open .dskm_ftright{display:none}
		  .dskm_ftbar{padding:6px 12px;gap:6px}
		  .dskm_fview,.dskm_fta,.dskm_mdview{padding:14px 16px}
		  .dskm_discard span{width:100%}
		}
		@media(max-width:640px){
		  dialog.dskm_mask{width:calc(100vw - 24px);max-height:calc(100dvh - 24px);border-radius:16px}
		  .dskm_ftouter{height:82dvh}
		}
		/* Package browser, member editor and per-scope activation */
		.dskm_pkgpanel,.dskm_pkgedit{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;min-width:0}
		.dskm_pkgbar{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-width:0}
		.dskm_pkgbar .dskm_btn{display:inline-flex;align-items:center;justify-content:center;min-height:32px;box-sizing:border-box}
		.dskm_pkgbar strong,.dskm_pkgempty strong{font-size:15px;font-weight:600;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
		.dskm_pkgbar strong{min-width:0;flex:0 1 auto;max-width:100%}
		.dskm_pkgspace{flex:1}
		.dskm_pkginfo,.dskm_pkgempty{font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.6;overflow-wrap:anywhere}
		.dskm_pkgempty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:56px 20px;border:1px dashed var(--dsw-alias-border-l2);border-radius:14px}
		.dskm_pkgempty svg{margin-bottom:6px}
		.dskm_manager .dskm_pkgprimary{color:var(--dsw-alias-bg-base);background:var(--dsw-alias-label-primary);border-color:transparent;transition:opacity .12s}
		.dskm_manager .dskm_pkgprimary:hover{background:var(--dsw-alias-label-primary);opacity:.86}
		.dskm_pkgbar label:focus-within,.dskm_pkgrow:focus-within{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
		.dskm_pkgsplit{display:grid;grid-template-columns:minmax(160px,26%) minmax(0,1fr);min-height:300px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px}
		.dskm_pkgnav{padding:10px;display:flex;flex-direction:column;gap:4px;border-right:1px solid var(--dsw-alias-border-l1);min-width:0}
		.dskm_pkgfolder,.dskm_pkgrow{border:0;background:transparent;cursor:pointer;font-family:inherit;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);display:flex;gap:10px;align-items:center;text-align:left;min-width:0}
		.dskm_pkgfolder{padding:10px;border-radius:8px}
		.dskm_pkgfolder svg,.dskm_pkgrow svg{flex:none}
		.dskm_pkgfolder span,.dskm_pkgtext,.dskm_pkgmeta{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
		.dskm_membership{display:flex;align-items:center;gap:3px}
		.dskm_membername{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
		.dskm_membercount{flex:none;font-variant-numeric:tabular-nums}
		@container dskm-list (max-width:760px){
		  .dskm_g4 .dskm_memberprefix{display:none}
		}
		.dskm_pkgfolder small{margin-left:auto;font-size:12px;font-weight:400;font-variant-numeric:tabular-nums}
		.dskm_pkgfolder:hover,.dskm_pkgrow:hover{background:var(--dsw-alias-interactive-bg-hover)}
		.dskm_pkgfolder[aria-pressed=true]{background:var(--dsw-alias-appearance-selected-fill,var(--dsw-alias-interactive-bg-hover));color:var(--dsw-alias-label-primary);font-weight:600}
		.dskm_pkgcontent{min-width:0;padding:14px 18px}
		.dskm_pkgcontent .dskm_pkgbar{display:grid;grid-template-columns:minmax(0,1fr) auto auto;padding:0 4px 12px;border-bottom:1px solid var(--dsw-alias-border-l1)}
		.dskm_pkgitems{display:flex;flex-direction:column;gap:3px;padding:5px 0}
		.dskm_pkgrow{padding:12px 6px;border-radius:8px;width:100%;box-sizing:border-box}
		.dskm_pkgrow .dskm_pkgtext{display:grid;flex:1;gap:3px}
		.dskm_pkgname,.dskm_pkgrow .dskm_pkginfo,.dskm_shared{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
		.dskm_pkgname{font-size:14px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary)}
		.dskm_pkgmeta{display:grid;max-width:35%;text-align:right;gap:3px}
		.dskm_shared{justify-self:end;max-width:100%;border-radius:5px;padding:1px 6px;box-sizing:border-box;font-size:11px;line-height:18px;color:var(--dsw-alias-label-primary);background:var(--dsw-specific-selector,var(--dsw-alias-interactive-bg-hover))}
		.dskm_pkgfield{display:grid;gap:6px;color:var(--dsw-alias-label-secondary);font-size:13px}
		.dskm_manager .dskm_pkgsearch{min-width:120px;flex:1 1 160px}
		.dskm_pkgedit .dskm_pkgitems{max-height:min(48dvh,520px);overflow:auto;overscroll-behavior:contain;border-top:1px solid var(--dsw-alias-border-l1)}
		.dskm_pkgrow input{width:16px;height:16px;flex:none;appearance:auto;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}
		.dskm_manager .dskm_search input[type=search]{min-width:min(160px,100%)}
		.dskm_pkgtitle{display:flex;align-items:center;gap:6px 12px;flex-wrap:wrap;min-width:0}
		.dskm_pkgsource{min-width:0;max-width:100%;background:var(--dsw-alias-interactive-bg-hover);border-radius:6px;padding:2px 7px;box-sizing:border-box;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);text-decoration:none;overflow-wrap:anywhere}
		a.dskm_pkgsource:hover{text-decoration:underline}
		.dskm_pkgcontent .dskm_pkgbar:has(.dskm_update){grid-template-columns:minmax(0,1fr) auto auto auto}
		.dskm_ghstate{max-width:36%;font-size:12px;text-align:right;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
		.dskm_ghrow:has(input:disabled){cursor:default}
		.dskm_packgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:6px}
		.dskm_packcard{display:flex;flex-direction:column;position:relative;gap:16px;min-width:0;border:1px solid var(--dsw-alias-border-l2);padding:15px;border-radius:12px;color:var(--dsw-alias-label-primary)}
		.dskm_packcard[data-enabled=true]{background:rgba(16,185,129,.09);border-color:rgba(16,185,129,.32)}
		.dskm_packcard:hover{border-color:var(--dsw-alias-label-tertiary)}
		.dskm_openpack,.dskm_packswitch{display:flex;gap:9px;color:inherit;cursor:pointer;border:0;background:transparent;font:inherit}
		.dskm_openpack{align-items:flex-start;min-width:0;text-align:left;padding:0;line-height:21px;font-size:14px;font-weight:600;overflow-wrap:anywhere}
		.dskm_openpack svg{margin-top:2px;flex:none;color:var(--dsw-alias-label-secondary)}
		.dskm_packcard[data-enabled=true] .dskm_openpack svg{color:#10b981}
		.dskm_openpack:after{content:"";position:absolute;inset:0;border-radius:12px}
		.dskm_packstats{display:flex;align-items:center;gap:14px;margin-top:auto}
		.dskm_packusage{flex:1;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
		.dskm_packusage strong{color:var(--dsw-alias-label-primary);font-weight:600}
		.dskm_packusage>div{height:4px;margin-top:7px;background:var(--dsw-alias-interactive-bg-hover);overflow:hidden;border-radius:4px}
		.dskm_packusage span{height:100%;display:block;background:#10b981}
		.dskm_packswitch{position:relative;z-index:1;align-items:center;font-size:12px;line-height:20px;padding:6px 2px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
		.dskm_packswitch:disabled{opacity:.55;cursor:default}
		.dskm_packswitch span{display:block;width:32px;height:19px;padding:3px;box-sizing:border-box;border-radius:12px;background:var(--dsw-alias-label-tertiary)}
		.dskm_packswitch span:after{content:"";display:block;width:13px;height:13px;border-radius:50%;background:white}
		.dskm_packswitch[aria-checked=true] span{background:#0ba776}
		.dskm_packswitch[aria-checked=true] span:after{transform:translateX(13px)}
		.dskm_packdetail{padding:6px 0}
		.dskm_packdetail .dskm_packswitch{margin-left:auto}
		@container dskm-list (max-width:525px){
		  .dskm_packgrid{grid-template-columns:minmax(0,1fr);gap:8px}
		  .dskm_packcard{padding:12px;gap:10px}
		}
		@container (max-width:620px){
		  .dskm_pkgpanel>.dskm_pkgbar>.dskm_pkginfo{flex-basis:100%}
		  .dskm_pkgpanel>.dskm_pkgbar>.dskm_pkgspace{display:none}
		  .dskm_pkgpanel>.dskm_pkgbar>.dskm_btn{flex:1 0 auto}
		}
		@container (max-width:500px){
		  .dskm_pkgcontent .dskm_pkgbar,.dskm_pkgcontent .dskm_pkgbar:has(.dskm_update){grid-template-columns:1fr auto auto}
		  .dskm_pkgtitle{grid-column:1/-1}
		  .dskm_pkgcontent .dskm_update{justify-self:start}
		  .dskm_pkgcontent .dskm_pkgtitle+.dskm_btn:not(.dskm_update){grid-column:2}
		  .dskm_pkgpanel>.dskm_pkgbar{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
		  .dskm_pkgpanel>.dskm_pkgbar>.dskm_pkginfo{grid-column:1/-1}
		}
		@container (max-width:620px){
		  .dskm_pkgsplit{grid-template-columns:minmax(0,1fr);min-height:0}
		  .dskm_pkgnav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:36px;max-height:137px;box-sizing:border-box;border-right:0;border-bottom:1px solid var(--dsw-alias-border-l1);overflow-y:auto;overscroll-behavior:contain}
		  .dskm_pkgfolder{gap:6px;padding:8px 6px}
		  .dskm_pkgcontent{padding:10px}
		  .dskm_manager .dskm_pkgbar .dskm_btn{padding:4px 8px}
		  .dskm_pkgrow{gap:7px}
		  .dskm_manager .dskm_tabs{gap:14px;flex-wrap:wrap}
		}
		@container (max-width:500px){
		  .dskm_pkgnav{grid-template-columns:repeat(2,minmax(0,1fr))}
		  .dskm_manager .dskm_pkgsearch{flex-basis:120px}
		}

		`;
		const tagId = "@yanglaofish/dsh-skill-manager/styles.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@yanglaofish/dsh-skill-manager";
			tag.dataset.pluginCss = tagId;
			tag.textContent = css;
			document.head.appendChild(tag);
		}

		async function api(path, options, owner) {
			const res = await fetch(API + path, options);
			// The fence answers 403 with a text/plain body, and a dead host can
			// answer an HTML error page; res.json() would reject and surface as
			// an unhandled rejection in fire-and-forget callers. Normalize to a
			// { ok:false } result instead so every caller's !data.ok branch owns
			// the failure.
			let data;
			try { data = await res.json(); }
			catch {
				return { ok: false, error: `请求失败（HTTP ${res.status}）` };
			}
			if (data && typeof data === "object" && data.ok === undefined) data.ok = res.ok;
			if (res.ok && data?.ok && path !== "/packages/github/preview" && options?.method?.toUpperCase() === "POST") {
				let body = {};
				try { body = JSON.parse(options.body); } catch { /* 文件导入没有 JSON 请求体 */ }
				for (const listener of skillChangeListeners) {
					try { listener({ path, sessionId: body?.sessionId, cwd: body?.cwd, owner }); }
					catch (error) { console.warn("[skill-manager] 刷新通知失败", error); }
				}
			}
			return data;
		}

		const h = react.createElement;
		// DSH 0.3 reads both labels.code and labels.footnotes during rendering.
		const markdownLabels = {
			code: { copyLabel: "复制代码", copiedLabel: "已复制" },
			footnotes: "脚注",
		};
		const icons = {
			check: "M5 12l4 4L19 6",
			filters: "M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z",
			book: "M4 4h6l2 2 2-2h6v15h-6l-2 2-2-2H4z M12 6v15",
			file: "M6 3h8l5 5v13H5V3z M14 3v6h5 M9 13h6 M9 17h4",
			folder: "M3 6a1 1 0 0 1 1-1h6l2 2h8a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z",
			down: "m6 9 6 6 6-6", right: "m9 6 6 6-6 6",
			close: "M5 5l14 14M19 5 5 19",
			edit: "m16 4 4 4M4 20l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15z",
			trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7",

			g2: "M3 4h7v16H3zM14 4h7v16h-7z",
			g4: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
		};
		function icon(name, size = 16) {
			return h("svg", { className: "dskm_icon", width: size, height: size, viewBox: "0 0 24 24",
				fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true },
				h("path", { d: icons[name] }));
		}

		function FileTreeNode({ node, depth, selected, onSelect }) {
			const dir = node.type === "dir";
			const [open, setOpen] = useState(dir && selected.startsWith(node.path + "/"));
			const active = !dir && selected === node.path;
			return h(react.Fragment, null,
				h("button", {
					type: "button", className: "dskm_ftnode" + (active ? " dskm_ftsel" : ""),
					style: { paddingLeft: 9 + Math.min(depth, 6) * 12 }, title: node.path,
					"aria-expanded": dir ? open : undefined, "aria-current": active ? "page" : undefined,
					onClick: () => dir ? setOpen(!open) : onSelect(node.path),
				},
					icon(dir ? "folder" : "file"),
					h("span", { className: "dskm_ftname" }, node.name),
					dir && icon(open ? "down" : "right", 14)),
				dir && open && node.children?.map(child =>
					h(FileTreeNode, { key: child.path, node: child, depth: depth + 1, selected, onSelect }))
			);
		}

		function findSkillMdPath(nodes) {
			const main = nodes.find(n => n.type !== "dir" && n.name === "SKILL.md");
			if (main) return main.path;
			for (const n of nodes) {
				if (!n.children) continue;
				const match = findSkillMdPath(n.children);
				if (match) return match;
			}
			return "";
		}

		// Keep YAML out of the Markdown parser (the closing --- becomes a heading).
		// The editor and save request always use the entire original document.
		function renderDocument(path, text, editing) {
			const meta = /(?:^|\/)SKILL\.md$/i.test(path)
				? /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
				: null;
			return h("div", { className: "dskm_mdview", key: path },
				meta && h("details", { className: "dskm_meta" },
					h("summary", null, "技能元数据"), h("pre", null, meta[1])),
				h(PanelBoundary, {
					key: editing ? "draft" : "saved",
					fallback: h("pre", { className: "dskm_fview" }, meta ? text.slice(meta[0].length) : text),
				}, h(MarkdownText, { text: meta ? text.slice(meta[0].length) : text, labels: markdownLabels }))
			);
		}

		function SkillDetailModal({ skill, cwd, onClose }) {
			const dialog = useRef(null);
			const ftRef = useRef(null);
			const readId = useRef(0);
			const [fileTree, setFileTree] = useState(null);
			const [treeError, setTreeError] = useState("");
			const [fileError, setFileError] = useState("");
			const [err, setErr] = useState("");
			const [curFile, setCurFile] = useState("");
			const [fileContent, setFileContent] = useState(null);
			const [fileDraft, setFileDraft] = useState("");
			const [fileSaving, setFileSaving] = useState(false);
			const [fileEditing, setFileEditing] = useState(false);
			const [filePreview, setFilePreview] = useState(true);
			const [filesOpen, setFilesOpen] = useState(false);
			const [pending, setPending] = useState(null);
			const [leftW, setLeftW] = useState(222);
			const [wrapH, setWrapH] = useState("68vh");
			const [dragging, setDragging] = useState(false);
			const dirty = fileEditing && fileDraft !== fileContent;
			const markdown = /\.md$/i.test(curFile) && !!MarkdownText;
			const target = "?name=" + encodeURIComponent(skill?.name ?? "") + (cwd ? "&cwd=" + encodeURIComponent(cwd) : "");

			useEffect(() => {
				const element = dialog.current;
				element?.showModal();
				return () => element?.close();
			}, []);

			async function loadFile(path) {
				const id = ++readId.current;
				setCurFile(path);
				setFileContent(null);
				setFileError("");
				setFileDraft("");
				setFileEditing(false);
				setFilePreview(true);
				setErr("");
				try {
					const data = await api("/skill-file" + target + "&path=" + encodeURIComponent(path));
					if (readId.current !== id) return;
					if (data.ok && typeof data.content === "string") {
						setFileContent(data.content);
						setFileDraft(data.content);
					} else setFileError(data.error || "无法读取该文件");
				} catch (error) {
					if (readId.current === id) setFileError(String(error));
				}
			}

			useEffect(() => {
				let cancelled = false;
				setFileTree(null);
				setTreeError("");
				api("/skill-files" + target).then(data => {
					if (cancelled) return;
					if (!data.ok) { setTreeError(data.error || "文件树加载失败"); return; }
					const files = data.files ?? [];
					const nodes = files.length === 1 && files[0].path === "" ? files[0].children ?? [] : files;
					// Pin the entry point above auxiliary files, keeping their order.
					const first = nodes.find(n => n.type === "file" && n.name === "SKILL.md");
					setFileTree(first ? [first, ...nodes.filter(n => n !== first)] : nodes);
					const md = findSkillMdPath(nodes);
					if (md) loadFile(md);
				}).catch(() => { if (!cancelled) setTreeError("文件树加载失败"); });
				return () => { cancelled = true; ++readId.current; };
			}, [target]);

			function leave(action, force = false) {
				if (fileSaving) return;
				setFilesOpen(false);
				if (action.path && action.path === curFile && !fileError) return;
				if (dirty && !force) { setPending(action); return; }
				setPending(null);
				if (action.close) return onClose();
				if (action.path) return loadFile(action.path);
				setFileDraft(fileContent ?? "");
				setFileEditing(false);
				setFilePreview(true);
				setErr("");
			}
			function close() { leave({ close: true }); }
			function escape() {
				if (pending) setPending(null);
				else if (filesOpen) setFilesOpen(false);
				else close();
			}
			async function saveFile() {
				if (!curFile || fileSaving || !dirty) return;
				if (fileDraft.length > 2 * 1024 * 1024) {
					setErr("文件超过 2MB 保存上限");
					return;
				}
				setPending(null);
				await withBusy(setFileSaving, setErr, async () => {
					const data = await api("/skill-file", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ name: skill.name, path: curFile, content: fileDraft, cwd: cwd || undefined }),
					});
					if (!data.ok) { setErr(data.error ?? "保存失败"); return; }
					setFileContent(fileDraft);
					setFileEditing(false);
					setFilePreview(true);
				});
			}

			// Pointer capture keeps the splitters usable outside their thin hit area.
			function splitter(vertical) {
				return h("div", {
					className: vertical ? "dskm_resizery" : "dskm_resizer",
					title: vertical ? "拖动调整窗口高度" : "拖动调整文件栏宽度",
					onPointerDown: e => {
						e.preventDefault();
						e.currentTarget.setPointerCapture(e.pointerId);
						setDragging(true);
					},
					onLostPointerCapture: () => setDragging(false),
					onPointerMove: e => {
						if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
						const rect = ftRef.current.getBoundingClientRect();
						if (vertical) {
							const desired = rect.height + 2 * (e.clientY - rect.bottom + 5);
							setWrapH(Math.min(Math.max(desired, innerHeight * .3), innerHeight * .8) + "px");
						} else setLeftW(Math.max(158, Math.min(e.clientX - rect.left, rect.width * .48, rect.width - 330)));
					},
				});
			}

			if (!skill) return null;
			const btn = (label, action, props, symbol) =>
				h("button", { type: "button", className: "dskm_btn", onClick: action, ...props }, symbol ? icon(symbol) : null, label);
			const mode = (preview, label) => btn(label, () => setFilePreview(preview), {
				className: "dskm_viewbtn" + (filePreview === preview ? " dskm_viewbtn_on" : ""),
				"aria-pressed": filePreview === preview,
			});
			const fileView = () => {
				if (fileError) return h("div", { className: "dskm_errblock", role: "alert" }, fileError);
				if (fileContent === null) return h("div", { className: "dskm_empty" },
					curFile || (!fileTree && !treeError) ? "加载中…" : treeError || "请选择文件");
				if (markdown && filePreview) return renderDocument(curFile, fileEditing ? fileDraft : fileContent, fileEditing);
				if (!fileEditing) return h("pre", { key: curFile, className: "dskm_fview" }, fileContent);
				return h("textarea", {
					className: "dskm_fta", "aria-label": "编辑 " + curFile, value: fileDraft, readOnly: fileSaving,
					spellCheck: false, autoFocus: true,
					onChange: e => { setFileDraft(e.target.value); setPending(null); },
				});
			};
			return h("dialog", {
				className: "dskm_mask", ref: dialog, "aria-label": skill.name || "技能详情",
				onClick: e => { if (e.target === e.currentTarget) close(); },
				onCancel: e => { e.preventDefault(); escape(); },
				onKeyDown: e => {
					if (e.nativeEvent?.isComposing) return;
					if (e.key === "Escape") {
						e.preventDefault(); e.stopPropagation(); escape();
					} else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && fileEditing) {
						e.preventDefault(); e.stopPropagation(); saveFile();
					}
				},
			},
				h("div", { className: "dskm_modal" },
					h("div", { className: "dskm_mhead" },
						icon("book", 19),
						h("span", { className: "dskm_mtitle", title: skill.name }, skill.name || "技能详情"),
						dirty && h("span", { className: "dskm_dirty" }, "未保存"),
						h("div", { className: "dskm_ftactions" },
							fileEditing
								? h(react.Fragment, null,
									btn("取消", () => leave({}), { disabled: fileSaving }),
									btn(fileSaving ? "保存中…" : "保存", saveFile, {
										className: "dskm_btn dskm_savebtn", disabled: fileSaving || !dirty, title: "保存 (Ctrl / ⌘ + S)",
									}))
								: fileContent !== null && btn("编辑", () => {
									setFilesOpen(false); setFilePreview(false); setFileEditing(true);
								}, { className: "dskm_btn dskm_ftedit" }, "edit"),
							btn(null, close, {
								className: "dskm_btn dskm_iconbtn dskm_close", "aria-label": "关闭", title: "关闭 (Esc)", disabled: fileSaving,
							}, "close")
						)
					),
					pending && h("div", { className: "dskm_discard", role: "alert" },
						h("span", null, "当前文件有未保存的更改。"),
						btn("继续编辑", () => setPending(null), { autoFocus: true }),
						btn("放弃更改", () => leave(pending, true), { className: "dskm_btn dskm_danger" })
					),
					err && h("div", { className: "dskm_errblock", role: "alert" }, err),
					h("div", { className: "dskm_ftouter", ref: ftRef, style: { "--dskm-height": wrapH } },
						h("div", { className: "dskm_ftwrap" + (dragging ? " dskm_dragging" : "") + (filesOpen ? " dskm_files_open" : "") },
							h("div", { className: "dskm_ftleft", style: { "--dskm-tree": leftW + "px" } },
								h("div", { className: "dskm_fileheading" }, "文件",
									btn(null, () => setFilesOpen(false), { className: "dskm_btn dskm_iconbtn", "aria-label": "收起文件列表" }, "close")),
								fileTree?.length
									? fileTree.map(node => h(FileTreeNode, {
										key: node.path, node, depth: 0, selected: curFile, onSelect: path => leave({ path }),
									}))
									: h("div", { className: "dskm_empty" }, treeError || (fileTree ? "无文件" : "加载中…"))
							),
							splitter(false),
							h("div", { className: "dskm_ftright" },
								h("div", { className: "dskm_ftbar" },
									btn(null, () => setFilesOpen(true), { className: "dskm_btn dskm_iconbtn dskm_filesbtn", "aria-label": "打开文件列表", title: "打开文件列表" }, "folder"),
									h("span", { className: "dskm_ftpath", title: curFile }, curFile || "文件"),
									markdown && fileContent !== null && h("div", { className: "dskm_viewbar", role: "group", "aria-label": "文件视图" },
										mode(false, "源码"), mode(true, "预览"))
								),
								fileView()
							)
						),
						splitter(true)
					)
				)
			);
		}

		// Only send files below a skill root. A repository may also contain
		// unrelated project files and local configuration.
		function packageFiles(files) {
			const pathOf = file => file.webkitRelativePath.replaceAll("\\", "/");
			const roots = files.filter(f => f.name === "SKILL.md").map(f => pathOf(f).slice(0, -"SKILL.md".length));
			if (!roots.length) throw new Error("所选文件夹内没有 SKILL.md");
			if (roots.length > 200) throw new Error("单包最多导入 200 个技能");
			const selected = files.filter(f => roots.some(prefix => pathOf(f).startsWith(prefix)));
			if (selected.length > 1000 || selected.reduce((size, f) => size + f.size, 0) > 50 * 1024 * 1024) {
				throw new Error("文件夹最多 1000 个文件，总大小不超过 50 MB");
			}
			return { name: roots[0].split("/")[0], directory: selected, repository: "" };
		}
		function packageLabels(packages, name) {
			return packages.filter(p => p.members.includes(name)).map(p => p.name);
		}
		function packageTag(packages, name) {
			const labels = packageLabels(packages, name);
			return labels.length ? h("span", { className: "dskm_membership", title: "所属技能包 · " + labels.join("、") },
				h("span", { className: "dskm_membername" }, h("span", { className: "dskm_memberprefix" }, "包 · "), labels[0]),
				labels.length > 1 && h("span", { className: "dskm_membercount" }, "+" + (labels.length - 1))) : null;
		}

		// The filter only reads membership. Package activation is controlled independently.
		// Package membership is the only grouping shown in day-to-day filters.
		function usePackageFilter(packages, setPage) {
			const [ids, setIds] = useState([]);
			const options = packages.map(p => [p.id, p.name]);
			if (packages.length) options.push([":none", "未分包"]);
			const selected = new Set(options.map(([id]) => id).filter(id => ids.includes(id)));
			const members = new Set(packages.filter(p => selected.has(p.id)).flatMap(p => p.members));
			const assigned = selected.has(":none") && new Set(packages.flatMap(p => p.members));
			const toggle = id => {
				if (selected.has(id)) setIds(ids.filter(i => i !== id));
				else setIds([...selected, id]);
				setPage?.(0);
			};
			return {
				count: selected.size, active: selected.size > 0, clear: () => setIds([]),
				matches: s => !selected.size || (s.origin !== "preset" && !s.preset &&
					(members.has(s.name) || (assigned && !assigned.has(s.name)))),
				groups: filterGroup("技能包", options, id => selected.has(id), toggle),
			};
		}

		const changeLabels = { new: "新增", update: "可更新", same: "已同步", reuse: "可复用",
			local: "本地已修改，保留", conflict: "同名冲突，跳过", removed: "上游已移除，本地保留" };
		const selectable = item => ["new", "update", "reuse"].includes(item.status);
		function GithubPanel({ pkg, cancel, done }) {
			const [url, setUrl] = useState("");
			const [name, setName] = useState("");
			const [preview, show] = useState(null);
			const [chosen, choose] = useState([]);
			const [busy, setBusy] = useState(false);
			const [notice, setNotice] = useState("");
			const post = (action, input) => api("/packages/github/" + action, {
				method: "POST", headers: { "content-type": "application/json" },
				body: JSON.stringify({ ...(pkg ? { id: pkg.id } : { url }), ...input }),
			});
			const scan = () => withBusy(setBusy, setNotice, async () => {
				show(null); choose([]);
				const result = await post("preview");
				if (!result.ok) return setNotice(result.error || "扫描失败");
				if (!pkg) setName(result.source.repo.split("/")[1]);
				show(result);
			});
			useEffect(() => { if (pkg) scan(); }, []);
			const save = () => withBusy(setBusy, setNotice, async () => {
				const result = await post("apply", { name, selected: chosen, revision: preview.revision, previewId: preview.previewId });
				if (!result.ok) return setNotice(result.error || "下载失败");
				done(result.package.id, (pkg ? "已更新 " : "已导入 ") + chosen.length + " 个技能");
			});
			const items = preview?.items ?? [];
			const available = items.filter(selectable);
			const size = items.filter(item => chosen.includes(item.name))
				.reduce((n, item) => n + (item.status === "reuse" ? 0 : item.bytes), 0);
			const action = (title, run, disabled, primary) => h("button", { type: "button",
				className: "dskm_btn" + (primary ? " dskm_pkgprimary" : ""), disabled: busy || !!disabled, onClick: run }, title);
			return h("section", { className: "dskm_pkgedit", "aria-busy": busy },
				h("div", { className: "dskm_pkgbar" },
					h("strong", null, pkg ? "检查更新 · " + pkg.name : "从 GitHub 导入"),
					h("span", { className: "dskm_pkgspace" }), action("取消", cancel)),
				pkg ? null
					: h("label", { className: "dskm_pkgfield" }, "GitHub 仓库链接",
						h("input", { className: "dskm_input", value: url, autoFocus: true, disabled: busy,
							placeholder: "https://github.com/obra/superpowers", onChange: e => { setUrl(e.target.value); show(null); setNotice(""); } })),
				h("div", { className: "dskm_pkgbar" },
					h("span", { className: "dskm_pkginfo" }, preview
						? preview.source.repo + " · " + preview.revision.slice(0, 8) + " · " + available.length + " 个可选"
						: busy ? "正在检查仓库…" : pkg ? pkg.github.repo : "支持公开仓库、子目录和 SKILL.md 链接。"),
					h("span", { className: "dskm_pkgspace" }),
					action(pkg ? "重新检查" : "扫描仓库", scan, !pkg && !url.trim(), !preview)),
				notice && h("div", { className: "dskm_notice", role: "alert" }, notice),
				preview && h(react.Fragment, null,
					!pkg && h("label", { className: "dskm_pkgfield" }, "技能包名称",
						h("input", { className: "dskm_input", disabled: busy, value: name, maxLength: 64, onChange: e => setName(e.target.value) })),
					h("div", { className: "dskm_pkginfo" }, pkg
						? "只更新勾选项。共享技能同步到所有引用它的包，新增成员会随已开启的包生效。修改过的本地文件会保留。"
						: "请核实仓库和技能内容。导入后默认关闭，已有同名技能只在内容一致时复用。"),
					h("div", { className: "dskm_pkgbar" },
						h("span", { className: "dskm_pkginfo" }, "已选 " + chosen.length + " 个" +
							(size ? " · " + (size < 1048576 ? Math.ceil(size / 1024) + " KB" : (size / 1048576).toFixed(1) + " MB") : "")),
						h("span", { className: "dskm_pkgspace" }),
						action(chosen.length && chosen.length === available.length ? "取消全选" : "全选可用项",
							() => choose(chosen.length === available.length ? [] : available.map(i => i.name)), !available.length),
						action(pkg ? "更新所选" : "导入所选", save, !chosen.length || size > 160 * 1048576 || (!pkg && !name.trim()), true)),
					h("span", { className: "dskm_pkginfo", role: "status" }, busy ? "正在下载并校验，请稍候…" :
						size > 160 * 1048576 ? "超过 160 MB，请分次选择" : "多文件技能可能需要下载仓库压缩包。"),
					h("div", { className: "dskm_pkgitems" }, items.map(item =>
						h("label", { key: item.name, className: "dskm_pkgrow dskm_ghrow" },
							h("input", { type: "checkbox", "aria-label": item.name, disabled: busy || !selectable(item), checked: chosen.includes(item.name),
								onChange: e => choose(e.target.checked ? [...chosen, item.name] : chosen.filter(n => n !== item.name)) }),
							h("span", { className: "dskm_pkgtext" },
								h("span", { className: "dskm_pkgname", title: item.name }, item.name),
								h("span", { className: "dskm_pkginfo", title: item.description }, item.description),
								item.shared?.length > 0 && h("span", { className: "dskm_pkginfo", title: item.shared.join("、") }, "共享 · " + item.shared.join("、"))),
							h("span", { className: "dskm_ghstate" }, changeLabels[item.status]))))));
		}

		function PackagePanel({ packages, skills, openSkill }) {
			const [remote, setRemote] = useState(null);
			const [selected, select] = useState("");
			const [draft, setDraft] = useState(null);
			const [keyword, search] = useState("");
			const packageFilter = usePackageFilter(packages);
			const [busy, setBusy] = useState(false);
			const [notice, setNotice] = useState("");
			const current = packages.find(p => p.id === selected) ?? packages[0];
			const pool = skills.filter(s => s.origin !== "preset");
			const byName = new Map(pool.map(s => [s.name, s]));
			const members = new Set(draft?.members ?? current?.members ?? []);
			const edit = value => {
				setNotice(""); search("");
				packageFilter.clear();
				setDraft(value ? { ...value } : null);
			};
			const submit = (action, value) => withBusy(setBusy, setNotice, async () => {
				let url = "/packages/" + action;
				let options = { method: "POST" };
				if (value.zip) {
					url += "?" + new URLSearchParams({ name: value.name, repository: value.repository ?? "" });
					options.body = await value.zip.arrayBuffer();
				} else {
					options.headers = { "content-type": "application/json" };
					const body = { name: value.name, repository: value.repository, members: value.members, id: value.id };
					if (value.directory) {
						body.files = [];
						for (const file of value.directory) {
							const b64 = await fileToBase64(file);
							if (file.size && !b64) throw new Error("文件读取失败 · " + file.name);
							body.files.push({ path: file.webkitRelativePath, b64 });
						}
					}
					options.body = JSON.stringify(body);
				}
				const result = await api(url, options);
				if (!result.ok) { setNotice(result.error ?? "操作失败"); return; }
				select(action === "delete" ? "" : result.package.id);
				edit(null);
				if (value.zip || value.directory) setNotice("已导入 " + result.imported + " 个技能" + (result.reused.length ? "，复用库中已有的 " + result.reused.join("、") : ""));
			});
			const button = (text, action, options = {}) => h("button", { type: "button", className: "dskm_btn", disabled: busy, onClick: action, ...options }, text);
			const note = notice && h("div", { className: "dskm_notice", role: "status" }, notice);
			const row = (name, editable) => {
				const skill = byName.get(name);
				const other = packageLabels(packages.filter(p => p.id !== (draft ?? current)?.id), name);
				const content = h("span", { className: "dskm_pkgtext" },
					h("span", { className: "dskm_pkgname", title: name }, name),
					h("span", { className: "dskm_pkginfo" }, skill ? skill.description : "技能已移出库，请取消勾选"));
				return h(editable ? "label" : "button", {
					key: name, className: "dskm_pkgrow",
					...(editable ? {} : { type: "button", onClick: () => openSkill(skill), disabled: !skill }),
				},
					editable && h("input", { type: "checkbox", checked: members.has(name), "aria-label": name, disabled: busy,
						onChange: e => {
							const next = new Set(members);
							if (e.target.checked) next.add(name); else next.delete(name);
							setDraft({ ...draft, members: [...next] });
						} }),
					content,
					h("span", { className: "dskm_pkgmeta" },
						other.length > 0 && h("span", { className: "dskm_shared", title: other.join("、") }, (editable ? "也在 " : "共享 · ") + other[0] + (other.length > 1 ? " +" + (other.length - 1) : ""))),
					!editable && icon("right", 14));
			};

			if (remote) return h(GithubPanel, { pkg: remote.pkg, cancel: () => setRemote(null), done: (id, message) => {
				setRemote(null); select(id); setNotice(message);
			} });
			if (draft) {
				const importing = draft.zip || draft.directory;
				const term = keyword.trim().toLowerCase();
				const visible = [...new Set([...members].filter(n => !byName.has(n)).concat(pool
					.filter(packageFilter.matches)
					.filter(s => [s.name, s.description].some(x => x?.toLowerCase().includes(term)))
					.map(s => s.name)))];
				const all = visible.length > 0 && visible.every(n => members.has(n));
				const bulk = () => {
					const next = new Set(members);
					for (const n of visible) if (all) next.delete(n); else if (byName.has(n)) next.add(n);
					setDraft({ ...draft, members: [...next] });
				};
				return h("section", { className: "dskm_pkgedit" },
					h("div", { className: "dskm_pkgbar" }, h("strong", null, draft.zip ? "从 ZIP 建包" : draft.directory ? "从目录建包" : draft.id ? "编辑技能包" : "新建技能包"),
						h("span", { className: "dskm_pkgspace" }),
						button("取消", () => edit(null)),
						button(importing ? "导入并建包" : "保存技能包", () => submit(draft.zip ? "import" : draft.directory ? "directory" : "save", draft), {
							className: "dskm_btn dskm_pkgprimary", disabled: busy || !draft.name.trim() })),
					note,
					h("label", { className: "dskm_pkgfield" }, "技能包名称",
						h("input", { className: "dskm_input", placeholder: "例如 前端开发", value: draft.name, maxLength: 64, autoFocus: true,
							disabled: busy, onChange: e => setDraft({ ...draft, name: e.target.value }) })),
					importing ? h(react.Fragment, null,
						h("div", { className: "dskm_pkginfo" }, "本地导入将创建自建包。需要跟踪仓库更新时，请使用「从 GitHub 导入」。"),
						h("div", { className: "dskm_pkginfo" }, (draft.zip?.name ?? draft.directory.length + " 个文件") + " · 自动识别各目录里的 SKILL.md。同名技能直接复用本地版本，导入后默认停用。"))
						: h(react.Fragment, null,
							h("div", { className: "dskm_pkginfo" }, draft.id ? "保存后同步更新正在使用此包的工作区和会话。其他包和手动选择仍会保留。" : "从技能库勾选成员，同一技能可以加入多个包。"),
							h("div", { className: "dskm_pkgbar" },
								h("input", { className: "dskm_input dskm_pkgsearch", type: "search", "aria-label": "搜索包成员", placeholder: "搜索技能名称或描述", value: keyword, onChange: e => search(e.target.value) }),
								packages.length > 0 ? h(FilterMenu, { count: packageFilter.count, reset: packageFilter.clear }, packageFilter.groups) : null),
							h("div", { className: "dskm_pkgbar" },
								h("span", { className: "dskm_pkginfo" }, "已选 " + members.size + " 个技能"),
								h("span", { className: "dskm_pkgspace" }),
								button(all ? "取消当前全选" : "全选当前", bulk, { disabled: !visible.length || busy })),
							h("div", { className: "dskm_pkgitems" }, visible.length ? visible.map(n => row(n, true))
								: h("div", { className: "dskm_empty" }, pool.length ? "没有匹配的技能" : "先从「全部技能」导入技能，或保存一个空包。"))));
			}

			return h("section", { className: "dskm_pkgpanel" },
				h("div", { className: "dskm_pkgbar" },
					h("span", { className: "dskm_pkginfo" }, packages.length + " 个包 · " + new Set(packages.flatMap(p => p.members)).size + " 个不同技能"),
					h("span", { className: "dskm_pkgspace" }),
					h("label", { className: "dskm_btn" }, "导入目录",
						h("input", { type: "file", webkitdirectory: "", multiple: true, className: "dskm_fileinput", "aria-label": "导入技能包文件夹", disabled: busy,
							onChange: e => {
								const files = Array.from(e.target.files ?? []); e.target.value = "";
								if (!files.length) return;
								try { edit(packageFiles(files)); }
								catch (error) { setNotice(error.message); }
							} })),
					h("label", { className: "dskm_btn" }, "导入 ZIP",
						h("input", { type: "file", accept: ".zip", className: "dskm_fileinput", "aria-label": "导入技能包 ZIP", disabled: busy, onChange: e => {
							const file = e.target.files?.[0]; e.target.value = "";
							if (!file) return;
							if (file.size > 50 * 1024 * 1024) { setNotice("ZIP 文件不能超过 50 MB"); return; }
							edit({ name: file.name.replace(/\.zip$/i, "").slice(0, 64), repository: "", zip: file });
						} })),
					button("从 GitHub 导入", () => setRemote({}), { "aria-label": "从 GitHub 导入" }),
					button("新建技能包", () => edit({ name: "", members: [] }), { className: "dskm_btn dskm_pkgprimary" })),
				note,
				!current ? h("div", { className: "dskm_pkgempty" }, icon("folder", 32),
					h("strong", null, "把常用技能放进同一个包"),
					h("span", null, "从技能库挑选成员，或从 GitHub、目录和 ZIP 导入。"))
					: h("div", { className: "dskm_pkgsplit" },
						h("nav", { className: "dskm_pkgnav", "aria-label": "技能包列表" }, packages.map(pkg =>
							h("button", { type: "button", key: pkg.id, className: "dskm_pkgfolder", "aria-label": "打开 " + pkg.name,
								"aria-pressed": current.id === pkg.id, disabled: busy, onClick: () => select(pkg.id) },
								icon("folder", 17), h("span", { title: pkg.name }, pkg.name), h("small", null, pkg.members.length)))),
						h("div", { className: "dskm_pkgcontent" },
							h("div", { className: "dskm_pkgbar" },
								h("div", { className: "dskm_pkgtitle" },
									h("strong", { title: current.name }, current.name),
									current.github ? h("a", { className: "dskm_pkgsource",
										href: "https://github.com/" + current.github.repo + (current.github.ref !== "HEAD" || current.github.path
											? "/tree/" + encodeURIComponent(current.github.ref) + "/" + current.github.path.split("/").map(encodeURIComponent).join("/") : ""),
										target: "_blank", rel: "noopener noreferrer", title: current.github.repo + " · " + (current.github.path || current.github.ref) },
										current.github.repo) : h("span", { className: "dskm_pkgsource" }, "自建")),
								current.github && button("检查更新", () => setRemote({ pkg: current }), { className: "dskm_btn dskm_update" }),
								button("编辑成员", () => edit(current), { "aria-label": "编辑技能包" }),
								button(icon("trash", 15), () => {
									if (window.confirm("删除「" + current.name + "」并停止它在工作区和会话中的启用？库文件、手动选择和其他包仍会保留。")) submit("delete", { id: current.id });
								}, { className: "dskm_btn dskm_danger", "aria-label": "删除技能包", title: "删除技能包" })),
							h("div", { className: "dskm_pkgitems" }, current.members.length ? current.members.map(n => row(n, false))
								: h("div", { className: "dskm_empty" }, "还没有成员，点「编辑成员」添加技能。")))));
		}

		function FilterMenu({ count, reset, children }) {
			const [open, setOpen] = useState(false);
			const trigger = useRef(null), panel = useRef(null), scroll = useRef(null);
			const reposition = useRef(null);
			useEffect(() => { reposition.current?.(); });
			useEffect(() => {
				if (!open) return;
				const menu = panel.current, button = trigger.current, list = scroll.current;
				// Use the top layer so narrow settings drawers can't clip the menu.
				menu.showPopover?.();
				const position = () => {
					const rect = button.getBoundingClientRect();
					const below = window.innerHeight - rect.bottom - 18;
					const above = rect.top - 18;
					const up = below < 240 && above > below;
					const space = up ? above : below;
					list.style.maxHeight = Math.max(46, Math.min(302, space - 47)) + "px";
					menu.style.left = Math.max(12, Math.min(rect.right - menu.offsetWidth,
						window.innerWidth - menu.offsetWidth - 12)) + "px";
					menu.style.top = Math.max(8, up ? rect.top - menu.offsetHeight - 6 : rect.bottom + 6) + "px";
				};
				const outside = e => {
					if (!button.contains(e.target) && !menu.contains(e.target)) setOpen(false);
				};
				const escape = e => {
					if (e.key !== "Escape") return;
					e.preventDefault(); e.stopPropagation(); setOpen(false); button.focus({ preventScroll: true });
				};
				reposition.current = position;
				position();
				const observer = new ResizeObserver(position);
				observer.observe(button);
				observer.observe(menu);
				window.addEventListener("resize", position);
				window.addEventListener("scroll", position, true);
				document.addEventListener("pointerdown", outside, true);
				document.addEventListener("focusin", outside);
				document.addEventListener("keydown", escape, true);
				return () => {
					reposition.current = null;
					observer.disconnect();
					window.removeEventListener("resize", position);
					window.removeEventListener("scroll", position, true);
					document.removeEventListener("pointerdown", outside, true);
					document.removeEventListener("focusin", outside);
					document.removeEventListener("keydown", escape, true);
				};
			}, [open]);
			return h(react.Fragment, null,
				h("button", { type: "button", ref: trigger, className: "dskm_filterbtn", "data-active": count > 0,
					"aria-label": "筛选技能", "aria-haspopup": "dialog", "aria-expanded": open,
					title: "已选 " + count + " 项筛选条件", onClick: () => setOpen(v => !v) },
					icon("filters", 16), "筛选", h("span", { className: "dskm_filtercount" }, count), icon("down", 14)),
				open && h("div", { ref: panel, className: "dskm_filtermenu", popover: "manual", role: "dialog", "aria-label": "技能筛选" },
					h("div", { className: "dskm_filterhead" },
						h("span", { "aria-live": "polite" }, "已选 " + count + " 项"),
						h("button", { className: "dskm_filterreset", type: "button", disabled: !count, onClick: reset }, "重置")),
					h("div", { className: "dskm_filterscroll", ref: scroll }, children)));
		}

		function filterGroup(label, items, checked, toggle) {
			if (!items.length) return null;
			return h("div", { className: "dskm_filtergroup", role: "group", "aria-label": label },
				h("div", { className: "dskm_filterlabel" }, label),
				items.map(([id, text]) => h("label", { key: id, className: "dskm_filterrow", title: text },
					h("input", { type: "checkbox", "aria-label": text, checked: checked(id), onChange: () => toggle(id) }),
					h("span", null, text))));
		}

		function statusPicker(value, onChange, setPage, extra, pack = false) {
			const change = v => { onChange(v); setPage(0); };
			return h(FilterMenu, {
				count: (value === "all" ? 0 : 1) + (extra?.count ?? 0),
				reset: () => { change("all"); extra?.clear(); },
			}, filterGroup(pack ? "包开关" : "启用状态", [["all", "全部"], ["enabled", pack ? "仅看开启" : "仅看启用"], ["disabled", pack ? "仅看关闭" : "仅看未启用"]],
				id => value === id, id => change(value === id ? "all" : id)), extra?.groups ?? null);
		}

		function matchesStatus(skill, status, enabled) {
			return status === "all" || (skill.origin !== "preset" && !skill.preset && Boolean(enabled) === (status === "enabled"));
		}

		function SkillManagerPanel(props) {
			const { initialSessionId = "", presentation = "settings" } = props;
			const [skills, setSkills] = useState([]);
			const [stats, setStats] = useState(null);
			const [loading, setLoading] = useState(true);
			const [error, setError] = useState("");
			const [modalSkill, setModalSkill] = useState(null); // skill and the location opened for editing
			const [pluginVer, setPluginVer] = useState(""); // bundle version from /view
			const [busy, setBusy] = useState(false);
			const [notice, setNotice] = useState("");
			const [tab, setTab] = useState("global");
			const [packages, setPackages] = useState([]);
			const [wsCwd, setWsCwd] = useState(""); // workspace picker selection
			const [wsKnown, setWsKnown] = useState([]); // known workspaces for the picker
			const [query, setQuery] = useState("");
			const [status, setStatus] = useState("all");
			const [results, setResults] = useState(null); // search results or null=idle
			const [searching, setSearching] = useState(false);
			const [page, setPage] = useState(0); // list pagination page index
			const packageFilter = usePackageFilter(packages, setPage);
			const [unmanaged, setUnmanaged] = useState(null); // ghost skills in engine roots; null=未检测
			const [layout, setLayout] = useState("g2");
			const [revision, setRevision] = useState(0);
			const listSequence = useRef(0);
			const searchSequence = useRef(0);
			// pending directory-import plan awaiting overwrite confirmation.
			// null = none; otherwise { groups, zipFiles, conflicts, names } where
			// conflicts = groups whose frontmatter name already exists in the
			// library (mirror import would replace them).
			const [importPlan, setImportPlan] = useState(null);
			// per-view page size: single rows=10, 2×5 grid=10, 4×5 grid=20
			const PAGE_SIZE = layout === "g4" ? 20 : 10;

			const refresh = useCallback(async () => {
				const sequence = ++listSequence.current;
				try {
					const data = await api("/list");
					if (sequence !== listSequence.current) return;
					if (data.ok) {
						setSkills(data.skills);
						setPackages(data.packages ?? []);
						setStats(data.stats ?? null);
						setError("");
					} else {
						setError(data.error ?? "加载失败");
					}
				} catch (e) {
					if (sequence === listSequence.current) setError(String(e));
				} finally {
					// engine-root ghost scan: non-fatal, never blocks the list
					try {
						const um = await api("/unmanaged");
						if (sequence === listSequence.current && um.ok) setUnmanaged(Array.isArray(um.items) ? um.items : []);
					} catch { /* keep previous state */ }
					if (sequence === listSequence.current) setLoading(false);
				}
			}, []);

			useEffect(() => { refresh(); return () => { listSequence.current++; }; }, [refresh, revision]);
			useSkillChanges((change) => {
				if (!change.path.startsWith("/session/")) setRevision((value) => value + 1);
			});

			// load the workspace picker list + default to the current session's
			// workspace (independent row above the search box, not inside the
			// workspace panel frame)
			useEffect(() => {
				let alive = true;
				(async () => {
					try {
						const data = await api("/view" + (initialSessionId ? "?sessionId=" + encodeURIComponent(initialSessionId) : ""));
						if (!alive) return;
						if (data.ok) {
							if (typeof data.version === "string") setPluginVer(data.version);
							if (Array.isArray(data.workspaces)) setWsKnown(data.workspaces);
							setWsCwd(current => {
								const list = data.workspaces ?? [];
								return list.find(w => sameCwdSeg(w.cwd, current))?.cwd
									|| list.find(w => sameCwdSeg(w.cwd, data.session?.cwd))?.cwd
									|| list[0]?.cwd || data.session?.cwd || "";
							});
						}
					} catch { /* non-fatal */ }
				})();
				return () => { alive = false; };
			}, [initialSessionId, revision]);

			// debounced cross-layer search. The workspace picker (wsCwd)
			// drives the wsEnabled state shown on each result row so search
			// results can enable/disable skills right in place.
			const doSearch = useCallback(async (q, cwd) => {
				const sequence = ++searchSequence.current;
				setSearching(true);
				try {
					const params = new URLSearchParams();
					if (q) params.set("q", q);
					if (initialSessionId) params.set("sessionId", initialSessionId);
					if (cwd) params.set("cwd", cwd);
					const data = await api("/search?" + params.toString());
					if (sequence === searchSequence.current) setResults(data.ok ? (data.results ?? []) : []);
				} catch {
					if (sequence === searchSequence.current) setResults([]);
				} finally {
					if (sequence === searchSequence.current) setSearching(false);
				}
			}, [initialSessionId]);

			useEffect(() => {
				searchSequence.current++;
				const q = query.trim();
				if (!q) { setResults(null); setSearching(false); return; }
				setSearching(true);
				const t = setTimeout(() => doSearch(q, wsCwd), 250);
				return () => { clearTimeout(t); searchSequence.current++; };
			}, [query, wsCwd, doSearch, revision]);

			const run = useCallback(async (op, name, extra) => {
				await withBusy(setBusy, setNotice, async () => {
					const data = await api("/" + op, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ name, ...extra }),
					});
					setNotice(data.ok ? `${op} 成功` + (data.backupPath ? `；原版本已备份：${data.backupPath}` : "") : data.error ?? "操作失败");
					if (data.ok) {
						if (op === "delete" && modalSkill && modalSkill.name === name) setModalSkill(null);
						await refresh();
					}
				});
			}, [refresh, modalSkill]);

			const adoptUnmanaged = async () => {
				await withBusy(setBusy, setNotice, async () => {
					const data = await api("/unmanaged/import", { method: "POST" });
					const nImp = (data.imported ?? []).length;
					const nRem = (data.removed ?? []).length;
					const nFail = (data.failed ?? []).length;
					setNotice(data.ok
						? `已收纳：${nImp} 个导入技能库、${nRem} 个源已移入备份` + (nFail ? `，${nFail} 个失败` : "") + (data.conflicts?.length ? `；同名内容不同，已保留：${data.conflicts.join("、")}` : "")
						: data.error ?? "操作失败");
					await refresh();
				});
			};

			const scanUnmanaged = async () => {
				await withBusy(setBusy, setNotice, async () => {
					const um = await api("/unmanaged");
					if (um.ok) {
						const items = Array.isArray(um.items) ? um.items : [];
						setUnmanaged(items);
						setNotice(items.length
							? `扫描完成：发现 ${items.length} 个游离技能（引擎/项目源，未纳入库）`
							: "扫描完成：未发现游离技能");
					} else {
						setNotice(um.error ?? "扫描失败");
					}
				});
			};

			// extract the frontmatter `name` from a SKILL.md text (best-effort; the
			// server does authoritative validation on upload)
			const parseSkillName = (raw) => {
				const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
				const m = (fm ? fm[1] : raw).match(/^name:\s*([^\r\n]+)$/m);
				return m ? m[1].trim() : "";
			};

			// Do the actual upload: directory groups as base64 batch, zips as
			// raw buffers. Shared by the direct path (no conflicts) and the
			// confirmed overwrite path.
			const doImport = async (groups, zipFiles) => {
				await withBusy(setBusy, setNotice, async () => {
					const batch = [];
					// directory groups first: SKILL.md + all siblings as base64
					for (const g of groups) {
						const filesPayload = [];
						let payloadSize = 0;
						let over = false;
						for (const it of g.items) {
							const b64 = await fileToBase64(it.f);
							payloadSize += b64.length;
							if (payloadSize > 72 * 1024 * 1024) { over = true; break; } // JSON body guard (~1.37x of 50MB raw)
							filesPayload.push({ path: it.path, b64 });
						}
						if (over) continue; // already reported by the size pre-check
						batch.push({ source: g.root, files: filesPayload });
					}
					const zips = [];
					for (const f of zipFiles) {
						zips.push({ source: f.name, buf: await f.arrayBuffer() });
					}
					let mdResult = null;
					if (batch.length) {
						mdResult = await api("/import/batch", {
							method: "POST",
							headers: { "content-type": "application/json" },
							body: JSON.stringify({ items: batch }),
						});
					}
					// then zips one by one
					const zipResults = [];
					for (const z of zips) {
						const r = await api("/import", { method: "POST", body: z.buf });
						zipResults.push({ source: z.source, ok: r.ok, name: r.name, error: r.error ?? "" });
					}
					const all = [
						...(mdResult?.ok && Array.isArray(mdResult.results) ? mdResult.results : []),
						...zipResults,
					];
					const okN = all.filter((r) => r.ok).length;
					const restoredN = all.filter((r) => r.ok).reduce((s, r) => s + (r.restored ?? 0), 0);
					const bad = all.filter((r) => !r.ok);
					setNotice(`导入完成：成功 ${okN} / ${all.length}` + (restoredN ? `（还原附属文件 ${restoredN} 个）` : "") + (bad.length ? `，失败 ${bad.length} 个` : ""));
					if (bad.length) {
						setError(bad.map((r) => `✗ ${r.source}：${r.error}`).join("\n"));
					} else {
						setError("");
					}
					await refresh();
					if (all.length === 0) setNotice("没有可导入的内容");
				});
			};

			// Identify directory groups whose frontmatter name already exists
			// in the library — mirror import would replace them, so they must
			// be confirmed before uploading.
			const onImportDir = async (e) => {
				// multi-pick folder input: every file carries webkitRelativePath.
				// A skill directory is one that contains a SKILL.md; every file
				// under that directory (scripts/, reference/, assets/, fonts, …)
				// is collected and uploaded together, so directory-imports get
				// the same full-fidelity restore as zip imports — not just the
				// SKILL.md doc. .zip files in the pick are imported as before.
				const files = e.target.files ? Array.from(e.target.files) : [];
				if (files.length === 0) return;
				const toRel = (f) => (f.webkitRelativePath || "").replace(/\\/g, "/");
				const zipFiles = files.filter((f) => /\.zip$/i.test(f.name));
				// First pass: locate every skill root (dirname of a SKILL.md).
				const roots = new Map(); // root rel path -> SKILL.md file
				for (const f of files) {
					if (/\.zip$/i.test(f.name)) continue;
					const rel = toRel(f);
					const parts = rel.split("/");
					if (parts[parts.length - 1] !== "SKILL.md") continue;
					const root = parts.slice(0, -1).join("/") || ".";
					if (!roots.has(root)) roots.set(root, []);
					roots.get(root).push(f);
				}
				// Second pass: group every sibling under its skill root.
				const groups = [];
				for (const [root] of roots) {
					const items = [];
					let mdText = "";
					for (const f of files) {
						if (/\.zip$/i.test(f.name)) continue;
						const rel = toRel(f);
						if (rel === root + "/SKILL.md" || rel.startsWith(root + "/")) {
							items.push({ path: rel.slice(root.length + 1), f });
							if (rel.endsWith("/SKILL.md")) {
								try { mdText = await f.text(); } catch { mdText = ""; }
							}
						}
					}
					groups.push({ root, items, mdText });
				}
				if (groups.length === 0 && zipFiles.length === 0) {
					setNotice("所选内容里没有含 SKILL.md 的技能目录或 .zip 文件（每个技能目录应含一个 SKILL.md）");
					e.target.value = "";
					return;
				}
				// front-end size pre-checks — surface the server's limits before
				// uploading, instead of failing after the transfer
				const MAX_ZIP = 50 * 1024 * 1024; // host: /import cap
				const MAX_DIR = 50 * 1024 * 1024; // per-skill-dir raw bytes (host: 100MB expanded)
				const overZip = zipFiles.filter((f) => f.size > MAX_ZIP);
				if (overZip.length) {
					setError(`跳过超限 zip（单个 >50MB）：${overZip.map((f) => f.name).join("、")}\n技能包请在 50MB 内（含解压后总大小 ≤100MB）`);
					e.target.value = "";
					return;
				}
				const overDir = groups.filter((g) => g.items.reduce((s, it) => s + it.f.size, 0) > MAX_DIR);
				if (overDir.length) {
					setError(`跳过超限技能目录（单个 >50MB）：${overDir.map((g) => g.root).join("、")}\n目录导入请控制在 50MB 内（含附属文件）`);
					e.target.value = "";
					return;
				}
				// Overwrite guard: mirror import REPLACES any same-named skill,
				// so confirm before uploading when the pick would overwrite one.
				const conflicts = groups
					.map((g) => ({ g, name: parseSkillName(g.mdText ?? "") }))
					.filter((c) => c.name && (skills ?? []).some((s) => s.name === c.name));
				if (conflicts.length > 0) {
					setImportPlan({ groups, zipFiles, conflicts });
					e.target.value = "";
					return;
				}
				await doImport(groups, zipFiles);
				e.target.value = "";
			};

			const confirmImport = async (skipExisting) => {
				if (!importPlan) return;
				const { groups, zipFiles, conflicts } = importPlan;
				setImportPlan(null);
				const conflictNames = new Set(conflicts.map((c) => c.name));
				const toImport = skipExisting ? groups.filter((g) => !conflictNames.has(parseSkillName(g.mdText ?? ""))) : groups;
				await doImport(toImport, zipFiles);
			};

			// File APIs resolve the selected source. Open immediately so a late /get
			// response cannot replace the document the user is already editing.
			const startEdit = ({ name, layer, workspace }) => {
				setModalSkill({ name, cwd: layer === "workspace" ? workspace : undefined });
			};

			const s = stats ?? { total: 0, globalEnabled: 0, globalDisabled: 0, preset: 0, workspaceCount: 0 };

			// pagination: slice a list and render a pager when it overflows
			const paginate = (list) => {
				if (!Array.isArray(list) || list.length <= PAGE_SIZE) return { items: list ?? [], total: list?.length ?? 0 };
				const total = list.length;
				const pages = Math.ceil(total / PAGE_SIZE);
				const cur = Math.min(page, pages - 1);
				const items = list.slice(cur * PAGE_SIZE, (cur + 1) * PAGE_SIZE);
				return { items, total, pages, cur };
			};
			const renderPager = (pg) => {
				if (!pg || typeof pg.pages !== "number" || pg.pages <= 1) return null;
				return react.createElement("div", { className: "dskm_pager" },
					react.createElement("button", { className: "dskm_btn", disabled: pg.cur <= 0, onClick: () => setPage(pg.cur - 1) }, "‹ 上一页"),
					react.createElement("span", { className: "dskm_legend" }, `第 ${pg.cur + 1} / ${pg.pages} 页（共 ${pg.total} 个）`),
					react.createElement("button", { className: "dskm_btn", disabled: pg.cur >= pg.pages - 1, onClick: () => setPage(pg.cur + 1) }, "下一页 ›")
				);
			};

			// pool sorting shared by library list + search results: presets last,
			// then alphabetical by name.
			const sortPool = (list) => (list ?? []).slice().sort((a, b) => {
				const rank = (x) => (x.origin === "preset" || x.preset ? 1 : 0);
				const ra = rank(a), rb = rank(b);
				if (ra !== rb) return ra - rb;
				return a.name.localeCompare(b.name);
			});

			// The library is always neutral. Activation belongs to a workspace or session.
			const poolRow = (item) => {
				// DSH can supply the same skill through several different presets.
				const key = JSON.stringify([item.preset?.id, item.workspace, item.name]);
				const isPreset = item.origin === "preset" || item.preset;
				const tag = isPreset ? (item.preset?.label ?? "preset")
					: item.layer === "workspace" && item.workspace ? baseNameOf(item.workspace)
					: packageTag(packages, item.name);
				return react.createElement(SkillCard, {
					key,
					name: item.name,
					desc: item.description || "",
					disabled: !!isPreset || busy,
					tag,
					onOpen: isPreset ? undefined : () => startEdit(item),
					onRemove: isPreset || item.layer === "workspace" ? undefined : () => {
						if (window.confirm("确认移除技能 " + item.name + " ？原版本会保留备份，其他来源的独立版本不受影响。")) run("delete", item.name);
					},
				});
			};

			const poolCls = layout === "g4" ? "dskm_grid dskm_g4" : "dskm_grid dskm_g2";

			// search results: same look as the library list — pure pool, NO
			// enable/disable and NO snippet line here. Same per-item actions as
			// the full library. Workspace hits edit their own file and cannot
			// delete a library entry. Preset hits stay read-only.
			// A library entry's own enabled flag only describes its storage location.
			const workspace = wsKnown.find(w => sameCwdSeg(w.cwd, wsCwd));
			const enabledNames = new Set(workspace?.enabled ?? []);
			const inScope = skill => packageFilter.matches(skill)
				&& matchesStatus(skill, status, enabledNames.has(skill.name));
			const emptyFilter = () => h("div", { className: "dskm_empty" }, "没有符合筛选条件的技能。");
			const renderSearchResults = () => {
				const sorted = sortPool(results).filter(inScope);
				if (!sorted.length) return emptyFilter();
				const pg = paginate(sorted);
				return react.createElement("div", { className: "dskm_ws" },
					react.createElement("div", { className: "dskm_legend" }, `找到 ${sorted.length} 个匹配 "${query.trim()}"`),
					react.createElement("div", { className: poolCls }, pg.items.map(poolRow)),
					renderPager(pg)
				);
			};

			// global tab list, paginated; preset entries are read-only cards
			const renderGlobalList = () => {
				const pg = paginate(skills.filter(inScope));
				if (!pg.total) return emptyFilter();
				return react.createElement("div", { className: "dskm_ws" },
					(status !== "all" || packageFilter.active) && h("div", { className: "dskm_legend" }, "符合筛选条件的技能共 " + pg.total + " 个"),
					react.createElement("div", { className: poolCls }, pg.items.map(poolRow)),
					renderPager(pg)
				);
			};

			return react.createElement("div", { className: "dskm dskm_manager " + (presentation === "panel" ? "dskm_panel" : "dskm_settings") },
				// header: title + scan + import
				react.createElement("div", { className: "dskm_h" },
					react.createElement("div", { className: "dskm_heading" },
						react.createElement("h2", { className: "dskm_title", title: pluginVer ? "技能管理 v" + pluginVer : undefined }, "技能库"),
						react.createElement("p", { className: "dskm_subtitle" }, tab === "global"
							? "导入后保留独立技能，可在「技能包」中分组。"
							: tab === "packages" ? "同一技能可以加入多个包，在工作区或会话中按包启用。"
							: "为工作区设置默认技能，会话中仍可独立选择。")
					),
					// right-aligned action cluster: scan sits next to import
					tab !== "packages" && react.createElement("div", { className: "dskm_headeractions" },
						react.createElement("button", {
							className: "dskm_btn dskm_hbtn",
							disabled: busy,
							onClick: () => scanUnmanaged(),
						}, "扫描本地技能"),
						react.createElement("label", { className: "dskm_btn dskm_hbtn dskm_primary" },
							"导入技能",
							react.createElement("input", {
								type: "file",
								webkitdirectory: "",
								multiple: true,
								className: "dskm_fileinput",
								"aria-label": "导入技能文件夹",
								disabled: busy,
								onChange: onImportDir,
							})
						)
					)
				),
				// overwrite confirm card: mirror import would REPLACE same-named
				// skills — ask before uploading. Skip-existing keeps the new
				// ones only; apply-all overwrites every conflict.
				importPlan
					? react.createElement("div", { className: "dskm_card dskm_importconfirm" },
						react.createElement("div", { className: "dskm_importconf_title" },
							"检测到 " + importPlan.conflicts.length + " 个技能在库中已存在，导入将覆盖它们（镜像语义，旧文件会被替换）"),
						react.createElement("div", { className: "dskm_importconf_list" },
							importPlan.conflicts.map((c) => react.createElement("span", { key: c.name, className: "dskm_badge dskm_stat_total" }, c.name))),
						react.createElement("div", { className: "dskm_importconf_btns" },
							react.createElement("button", { className: "dskm_btn dskm_danger", disabled: busy, onClick: () => confirmImport(true) }, "跳过已有的"),
							react.createElement("button", { className: "dskm_btn", disabled: busy, onClick: () => confirmImport(false) }, "覆盖全部"),
							react.createElement("button", { className: "dskm_btn", disabled: busy, onClick: () => setImportPlan(null) }, "取消")
						)
					)
					: null,
				// tab bar
				react.createElement("div", { className: "dskm_tabs" },
					react.createElement("button", {
						className: "dskm_tab " + (tab === "global" ? "dskm_tab_on" : ""),
						onClick: () => setTab("global"),
							"aria-pressed": tab === "global",
							"aria-label": "全部技能",
						}, "全部技能", !loading && !error
							? react.createElement("span", { className: "dskm_count", title: `共 ${s.total} 个技能` }, s.total)
							: null),
					h("button", { className: "dskm_tab " + (tab === "packages" ? "dskm_tab_on" : ""),
						onClick: () => { setTab("packages"); setNotice(""); }, "aria-pressed": tab === "packages", "aria-label": "技能包" },
						"技能包", packages.length > 0 && h("span", { className: "dskm_count" }, packages.length)),
					react.createElement("button", {
						className: "dskm_tab " + (tab === "workspace" ? "dskm_tab_on" : ""),
						onClick: () => setTab("workspace"),
							"aria-pressed": tab === "workspace",
						}, "工作区配置")
				),
				// 在库中按启用状态筛选时，明确展示所选工作区。
				tab === "workspace" || (tab === "global" && status !== "all")
					? react.createElement("div", { className: "dskm_wsbar dskm_wsrow" },
						react.createElement("span", { className: "dskm_legend" }, "工作区"),
						react.createElement("select", {
							className: "dskm_input dskm_select",
							value: wsCwd,
							disabled: busy,
							"aria-label": "工作区",
							onChange: e => { setWsCwd(e.target.value); setPage(0); },
						},
							wsKnown.length === 0
								? react.createElement("option", { value: "" }, "（暂无工作区，打开任意会话后自动出现）")
								: wsKnown.map((w) => react.createElement("option", { key: w.cwd, value: w.cwd },
									(w.exists ? "" : "⚠ ") + w.cwd
								))
						)
					)
					: null,
				// search box — library tab only. The workspace tab filters its own
				// view inside the panel (local name/desc), so "search" always
				// means "filter THIS context", never a foreign result set.
				tab === "global"
					? react.createElement("div", { className: "dskm_search" },
						react.createElement("input", {
							className: "dskm_input",
							type: "search",
							"aria-label": "搜索技能",
							placeholder: "搜索技能（名称 / 描述 / 正文）…",
							value: query,
							onChange: (e) => { setQuery(e.target.value); setPage(0); },
						}),
						query ? react.createElement("button", { className: "dskm_btn", onClick: () => { setQuery(""); setPage(0); } }, "清除") : null,
						statusPicker(status, setStatus, setPage, packageFilter),
						react.createElement(ViewSwitch, { mode: layout, onChange: (m) => { if (m === "folder") setTab("packages"); else setLayout(m); setPage(0); } })
					)
					: null,
				notice ? react.createElement("div", { className: "dskm_notice", role: "status" }, notice) : null,
				error ? react.createElement("div", { className: "dskm_desc dskm_errblock" }, error) : null,
				tab === "global"
					? (status !== "all" && (!workspace?.exists || !Array.isArray(workspace.enabled))
						? h("div", { className: "dskm_empty" }, "请选择可用的工作区以筛选启用状态。")
						: query.trim()
						? (searching
							? react.createElement("div", { className: "dskm_empty" }, "搜索中…")
							: results && results.length === 0
								? react.createElement("div", { className: "dskm_empty" }, `没有找到匹配 "${query.trim()}" 的技能`)
								: renderSearchResults()
						)
						: react.createElement(react.Fragment, null,
							// ghost skills detected in engine/project roots — adopt them
							Array.isArray(unmanaged) && unmanaged.length > 0
								? react.createElement("div", { className: "dskm_wsbar dskm_wsrow" },
									react.createElement("span", { className: "dskm_legend" },
										`发现 ${unmanaged.length} 个游离技能（引擎/项目源，未纳入库）：${unmanaged.map((u) => u.name).join("、")}`),
									react.createElement("button", { className: "dskm_btn", disabled: busy, onClick: () => adoptUnmanaged() }, "迁移入库")
								)
								: null,
							(loading
								? react.createElement("div", { className: "dskm_empty" }, "加载中…")
								: skills.length === 0
									? react.createElement("div", { className: "dskm_empty" }, "还没有技能。导入技能文件夹，或扫描已有技能源。")
									: renderGlobalList()))
					)
					: tab === "packages"
						? h(PackagePanel, { packages, skills, openSkill: startEdit })
						: react.createElement(WorkspaceSkillsPanel, { cwd: wsCwd, initialSessionId, onWorkspaces: setWsKnown }),
				// skill detail modal (GFM preview + file browser) covers the panel
				modalSkill
					? react.createElement(SkillDetailModal, {
						key: JSON.stringify([modalSkill.name, modalSkill.cwd]),
						skill: modalSkill,
						cwd: modalSkill.cwd,
						onClose: () => setModalSkill(null),
					})
					: null
			);
		}

		// browser-safe path basename
		function baseNameOf(p) {
			if (!p) return "";
			const parts = p.split(/[\\/]/).filter(Boolean);
			return parts[parts.length - 1] ?? "";
		}

		// Browser File → base64 data payload (for directory imports, so sibling
		// files survive the JSON hop alongside the SKILL.md doc).
		const fileToBase64 = (f) => new Promise((resolve) => {
			const r = new FileReader();
			r.onload = () => resolve(typeof r.result === "string" ? r.result.split(",")[1] ?? "" : "");
			r.onerror = () => resolve("");
			r.readAsDataURL(f);
		});

		// Path equality for the picker: normalize slashes (Windows registry keys
		// store \"\\\", the session store may hand over \"/\") before comparing.
		const sameCwdSeg = (a, b) => {
			const norm = (p) => (p || "").replace(/[\\/]+/g, "/").replace(/\/+$/, "");
			return norm(a) === norm(b);
		};

		// A native title button lets keyboard activation bubble to the same handler
		// as clicks anywhere on the card. Delete is a separate sibling button.
		function SkillCard({ name, desc, tag, warn, checked, disabled, onToggle, onOpen, onRemove }) {
			const toggleable = typeof onToggle === "function";
			const activate = toggleable ? () => onToggle(!checked) : onOpen;
			return react.createElement("div", {
				className: "dskm_card"
					+ (toggleable ? (checked ? " dskm_card_on" : " dskm_card_off") : " dskm_card_static")
					+ (onOpen ? " dskm_card_open" : "")
					+ (disabled ? " dskm_card_dis" : ""),
				onClick: disabled ? undefined : activate,
				role: toggleable ? "button" : undefined,
				"aria-pressed": toggleable ? !!checked : undefined,
				"aria-disabled": toggleable ? !!disabled : undefined,
				tabIndex: toggleable ? 0 : undefined,
				onKeyDown: toggleable && !disabled ? (e) => {
					if (e.key === " " || e.key === "Enter") { e.preventDefault(); activate(); }
				} : undefined,
			},
				react.createElement("div", { className: "dskm_cardhead" },
					toggleable ? react.createElement("span", { className: "dskm_dot " + (checked ? "dskm_dot_on" : "dskm_dot_off") }) : icon("book"),
					h(onOpen ? "button" : "span", {
						className: "dskm_cardname", title: name,
						...(onOpen ? { type: "button", disabled, "aria-label": "打开 " + name, "aria-haspopup": "dialog" } : {}),
					}, name),
					onRemove && h("button", {
						type: "button", className: "dskm_btn dskm_danger", disabled,
						"aria-label": "删除", title: "移除该技能并保留备份",
						onClick: e => { e.stopPropagation(); onRemove(); },
					}, icon("trash", 15))
				),
				react.createElement("span", { className: "dskm_carddesc", title: desc || "" }, desc || ""),
				tag || warn
					? react.createElement("div", { className: "dskm_cardtag" },
						tag ? react.createElement("span", { className: "dskm_tag dskm_tag_preset" }, tag) : null,
						warn ? react.createElement("span", { className: "dskm_tag dskm_tag_warn", title: warn.title }, warn.text) : null,
						!activate && h("span", { className: "dskm_legend" }, "预设只读")
					)
					: null
			);
		}

		function ViewSwitch({ mode, onChange }) {
			const btn = (m, label, title) => h("button", {
				className: "dskm_viewbtn" + (mode === m ? " dskm_viewbtn_on" : ""),
				type: "button", "aria-pressed": mode === m,
				onClick: () => onChange(m), title,
			}, icon(m, 14), label);
			return h("div", { className: "dskm_viewbar", role: "group", "aria-label": "技能布局" },
				btn("g2", "双栏", "双栏网格，每页 10 个"),
				btn("g4", "四栏", "四栏网格，每页 20 个"),
				btn("folder", "按包", "直接查看技能包"));
		}

		function PackageSwitch({ pkg, disabled, toggle }) {
			return h("button", { type: "button", className: "dskm_packswitch", role: "switch",
				"aria-label": pkg.name + "整包开关", "aria-checked": pkg.active,
				disabled: disabled || (!pkg.active && !pkg.members.length), onClick: () => toggle(pkg),
				title: pkg.active ? "停用此包，保留共享和单独启用的技能" : "启用此包的所有成员" },
				pkg.active ? "已开启" : "已关闭", h("span", { "aria-hidden": true }));
		}

		function PackageCards({ packages, disabled, toggle, open, empty }) {
			if (!packages.length) return h("div", { className: "dskm_empty" }, empty);
			return h("div", { className: "dskm_packgrid", role: "group", "aria-label": "按包启用" },
				packages.map(pkg => h("div", { key: pkg.id, className: "dskm_packcard", "data-enabled": pkg.active },
					h("button", { type: "button", className: "dskm_openpack", "aria-label": "查看 " + pkg.name,
						title: "查看成员 · " + pkg.name, onClick: () => open(pkg.id) },
						icon("folder", 18), h("span", null, pkg.name)),
					h("div", { className: "dskm_packstats" },
						h("div", { className: "dskm_packusage", title: "其他包或手动启用的成员也会计入。" },
							h("strong", null, pkg.enabledCount + " / " + pkg.members.length), " 个成员已启用",
							h("div", null, h("span", { style: { width: 100 * pkg.enabledCount / (pkg.members.length || 1) + "%" } }))),
						h(PackageSwitch, { pkg, disabled, toggle })))));
		}

		// ---------- workspace (L1) + session (L2) panel ----------
		// Shows the skill view for a workspace. cwd is controlled by the parent
		// (settings page owns the picker row; conversation tab passes the session's
		// workspace). embed hides the picker entirely.
		function WorkspaceSkillsPanel(props) {
			const { cwd: cwdProp, initialSessionId, embed, onWorkspaces } = props;
			const [cwd, setCwd] = useState(cwdProp ?? "");
			const sessionId = embed ? (initialSessionId ?? "") : "";
			const refreshSequence = useRef(0);
			const changeOwner = useRef({}).current;
			const [view, setView] = useState(null);
			const [loading, setLoading] = useState(false);
			const [busy, setBusy] = useState(false);
			const [notice, setNotice] = useState("");
			const [known, setKnown] = useState([]);
			const [page, setPage] = useState(0);
			const [q, setQ] = useState(""); // local filter (embed/session view)
			const [status, setStatus] = useState("all");
			const packageFilter = usePackageFilter(view?.packages ?? [], setPage);
			const [layout, setLayout] = useState("g2");
			const [folderId, openFolder] = useState("");
			const packMode = layout === "folder";
			const folder = packMode && (view?.packages ?? []).find(p => p.id === folderId);
			const packDisabled = busy || loading || !(embed ? sessionId : cwd);
			const browse = (mode, id = "") => {
				if (packMode || mode === "folder") {
					setQ(""); setStatus("all"); packageFilter.clear();
				}
				openFolder(id); setLayout(mode); setPage(0);
			};
			const PAGE_SIZE = layout === "g4" ? 20 : 10;

			useEffect(() => { setCwd(cwdProp ?? ""); }, [cwdProp]);

			const refresh = useCallback(async (targetCwd, keepNotice = false) => {
				const sequence = ++refreshSequence.current;
				const c = sessionId ? "" : (targetCwd ?? cwd);
				setLoading(true);
				if (!keepNotice) setNotice("");
				try {
					const q = new URLSearchParams();
					if (c) q.set("cwd", c);
					if (sessionId) q.set("sessionId", sessionId);
					const data = await api("/view?" + q.toString());
					if (sequence !== refreshSequence.current) return;
					if (data.ok) {
						setView(data);
						if (data.session?.error) setNotice(data.session.error);
						// the view carries the auto-registered workspaces list
						if (Array.isArray(data.workspaces)) {
							setKnown(data.workspaces);
							if (onWorkspaces) onWorkspaces(data.workspaces);
						}
						// session-backed panels: host resolves cwd from the session
						if (!c && data.session?.cwd) setCwd(data.session.cwd);
					} else setNotice(data.error ?? "加载失败");
				} catch (e) { if (sequence === refreshSequence.current) setNotice(String(e)); }
				finally { if (sequence === refreshSequence.current) setLoading(false); }
			}, [cwd, sessionId, onWorkspaces]);
			useSkillChanges((change) => {
				if (change.path.startsWith("/session/") && change.sessionId !== sessionId) return;
				if (change.path.startsWith("/workspace/") && change.cwd && !sameCwdSeg(change.cwd, cwd)) return;
				refresh();
			}, changeOwner);

			useEffect(() => {
				// Refresh whenever the controlled cwd or session changes: mount,
				// picker selection, or session resolution.
				setView(null);
				refresh(cwd);
				return () => { refreshSequence.current++; };
				/* eslint-disable-line */
			}, [cwd, sessionId]);

			const toggleWorkspace = async (name, enable) => {
				if (!cwd) return;
				const sequence = refreshSequence.current;
				await withBusy(setBusy, setNotice, async () => {
					const data = await api("/workspace/toggle", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ cwd, name, enable }),
					}, changeOwner);
					if (sequence !== refreshSequence.current) return;
					setNotice(data.ok ? (enable ? `已在工作区启用 ${name}` : `已停用 ${name}`) : data.error ?? "操作失败");
					await refresh(undefined, true);
				});
			};

			const togglePackage = async (pkg) => {
				if (embed ? !sessionId : !cwd) return;
				const sequence = refreshSequence.current;
				await withBusy(setBusy, setNotice, async () => {
					const data = await api(embed ? "/session/package" : "/workspace/package", {
						method: "POST", headers: { "content-type": "application/json" },
						body: JSON.stringify({ ...(embed ? { sessionId } : { cwd }), id: pkg.id, enable: !pkg.active }),
					}, changeOwner);
					if (sequence !== refreshSequence.current) return;
					setNotice(data.ok ? (pkg.active ? "已停用 " : "已启用 ") + pkg.name : data.error ?? "操作失败");
					await refresh(undefined, true);
				});
			};

			const toggleSession = async (name, targetChecked) => {
				if (!sessionId) { setNotice("无法确定当前会话：请从会话页的「技能」标签页操作"); return; }
				const sequence = refreshSequence.current;
				const curEff = new Set((view?.skills ?? [])
					.filter((s) => s.sessionEnabled)
					.map((s) => s.name));
				let next;
				if (targetChecked) next = new Set([...curEff, name]);
				else next = new Set([...curEff].filter((n) => n !== name));
				// Session picks are ALWAYS explicit now: a session may freely choose
				// any library skill (workspace enablement only sets the follow
				// default). Returning to follow is the explicit 回到跟随 button —
				// auto-detecting "checked all == back to follow" would silently
				// drop extra picks whenever the subset happens to cover the whole
				// workspace set, so it must not fire implicitly.
				await withBusy(setBusy, setNotice, async () => {
					const data = await api("/session/set", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ sessionId, enabled: [...next], explicit: true }),
					}, changeOwner);
					if (sequence !== refreshSequence.current) return;
					setNotice(data.ok ? (Array.isArray(data.dropped) && data.dropped.length ? `已更新，但有 ${data.dropped.length} 个技能不在技能库中、无法会话启用：${data.dropped.join("、")}` : "会话技能已更新") : data.error ?? "操作失败");
					await refresh(undefined, true);
				});
			};

			const resetToFollow = async () => {
				if (!sessionId) { setNotice("无法确定当前会话：请从会话页的「技能」标签页操作"); return; }
				const sequence = refreshSequence.current;
				// explicit=false with an empty subset → the session inherits the
				// workspace enabled set again (server-side intersection yields it)
				await withBusy(setBusy, setNotice, async () => {
					const data = await api("/session/set", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ sessionId, enabled: [], explicit: false }),
					}, changeOwner);
					if (sequence !== refreshSequence.current) return;
					setNotice(data.ok ? "已回到跟随工作区，本会话按工作区启用集生效" : data.error ?? "操作失败");
					await refresh(undefined, true);
				});
			};

			// Embed (conversation.view): the host wraps every view in its
			// transcript column, which the host's width handles resize via
			// --dsh-chat-content-width. Track that width so the panel body
			// aligns with the handles and dragging actually resizes this panel;
			// otherwise the handles float beside an unaffected full-width panel.
			const wsCls = "dskm_ws" + (embed ? " dskm_ws_col" : "");
			return react.createElement("div", { className: wsCls },
				notice ? react.createElement("div", { className: "dskm_desc" }, notice) : null,
				// 勾选后的刷新保留当前列表，切换工作区或会话时仍由上面的 effect 清空旧视图。
				!view
					? react.createElement("div", { className: "dskm_empty" }, "加载中…")
					: react.createElement("div", { className: "dskm_layers", "aria-busy": busy || loading },
							embed
								? react.createElement("div", { className: "dskm_wshead" },
									view.session?.cwd && view.session?.cwd !== ""
										? react.createElement("span", { className: "dskm_legend" },
											"当前工作区：", react.createElement("span", { className: "dskm_name" }, baseNameOf(view.session.cwd))
										)
										: react.createElement("span", { className: "dskm_legend" }, "当前会话技能"),
									react.createElement("span", {
										className: "dskm_mode " + (view.session?.explicit ? "dskm_mode_pin" : "dskm_mode_follow"),
										title: view.session?.explicit
											? "已固定自选：只按本会话勾选生效，不受工作区后续增删影响"
											: "跟随工作区：本会话与工作区启用集保持一致",
									}, view.session?.explicit ? "独立自选" : "跟随工作区")
								)
								: view.session?.cwd && view.session?.cwd !== ""
									? react.createElement("div", { className: "dskm_legend" },
										"当前工作区：", react.createElement("span", { className: "dskm_name" }, baseNameOf(view.session.cwd))
									)
									: null,
							embed && view.session?.explicit
								? react.createElement("div", { className: "dskm_followbar" },
									react.createElement("button", {
										className: "dskm_btn dskm_followbtn",
										disabled: busy || loading,
										onClick: resetToFollow,
										title: "恢复后本会话技能 = 工作区启用集，工作区后续增删自动同步",
									}, "↩ 回到跟随"),
									react.createElement("span", { className: "dskm_legend" }, "自动启用工作区全部技能，无需逐个勾选")
								)
								: null,
							embed
								? react.createElement("div", { className: "dskm_legend" },
									view.session?.explicit
										? "取消勾选 = 本会话停用；勾选任意技能请直接操作。"
										: "跟随工作区：展示工作区启用集；勾选任意技能即切换为独立自选（可从库中自由选用，不限于工作区）。"
								)
								: react.createElement("div", { className: "dskm_legend" }, "勾选 = 在当前工作区启用"),
							// local name/desc filter for the current view (workspace & session
							// tabs; the library tab keeps the cross-layer search bar)
							react.createElement("div", { className: "dskm_search" },
								react.createElement("input", {
									className: "dskm_input",
									type: "search",
									placeholder: packMode && !folder ? "搜索包名或成员…" : "搜索技能（名称 / 描述）…",
									"aria-label": "搜索技能",
									value: q,
									onChange: (e) => { setQ(e.target.value); setPage(0); },
								}),
								q ? react.createElement("button", { className: "dskm_btn", onClick: () => { setQ(""); setPage(0); } }, "清除") : null,
								statusPicker(status, setStatus, setPage, packMode ? null : packageFilter, packMode && !folder),
								h(ViewSwitch, { mode: layout, onChange: m => browse(m) })
							),
							folder && h("div", { className: "dskm_pkgbar dskm_packdetail" },
								h("button", { type: "button", className: "dskm_btn", onClick: () => browse("folder") }, "全部包"),
								h("strong", null, folder.name), h("span", { className: "dskm_pkginfo" }, folder.enabledCount + " / " + folder.members.length + " 个成员已启用"),
								h(PackageSwitch, { pkg: folder, disabled: packDisabled, toggle: togglePackage })),
							(() => {
								const kw = q.trim().toLowerCase();
								if (packMode && !folder) {
									const packs = view.packages ?? [];
									const search = value => value.toLowerCase().includes(kw);
									return h(PackageCards, {
										packages: packs.filter(p => matchesStatus(p, status, p.active)
											&& (!kw || search(p.name) || p.members.some(search))),
										disabled: packDisabled, toggle: togglePackage, open: id => browse("folder", id),
										empty: packs.length ? "没有符合条件的技能包。" : "请先在「技能库 → 技能包」新建或导入技能包。",
									});
								}
								const active = s => embed ? s.sessionEnabled : s.layer === "workspace";
								const all = (view.skills ?? [])
									.filter(s => folder ? folder.members.includes(s.name) : packageFilter.matches(s))
									.filter(s => matchesStatus(s, status, active(s)))
									.filter((s) => !kw
										|| (s.name ?? "").toLowerCase().includes(kw)
										|| (s.description ?? "").toLowerCase().includes(kw))
									.slice().sort((a, b) => {
										// enabled first, then name; presets always last
										const rank = (x) => x.origin === "preset" ? 2
											: active(x) ? 0 : 1;
										const ra = rank(a), rb = rank(b);
										if (ra !== rb) return ra - rb;
										return a.name.localeCompare(b.name);
									});
								const pages = Math.ceil(all.length / PAGE_SIZE);
								const cur = Math.min(page, Math.max(pages - 1, 0));
								const items = all.slice(cur * PAGE_SIZE, (cur + 1) * PAGE_SIZE);
								const itemCls = layout === "g4" ? "dskm_grid dskm_g4" : "dskm_grid dskm_g2";
								return react.createElement(react.Fragment, null,
									status !== "all" || packageFilter.active
										? h("div", { className: all.length ? "dskm_legend" : "dskm_empty" },
											all.length ? "符合筛选条件的技能共 " + all.length + " 个" : "没有符合筛选条件的技能。")
										: kw && all.length === 0
										? react.createElement("div", { className: "dskm_empty" }, `没有找到匹配 "${q}" 的技能`)
										: null,
									react.createElement("div", { className: itemCls }, items.map((s) => {
										const isPreset = s.origin === "preset";
										const enabled = isPreset || active(s);
										const warn = s.engineState === "missing"
											? { text: "未加载", title: "已启用，但 dsh 引擎实际未加载此技能（同名冲突、调用策略过滤或链接位置不符）" }
											: s.engineState === "shadowed"
												? { text: "被覆盖", title: `引擎加载了同名技能但来源是 ${s.engineSource ?? "其他层"}，本项目启用未生效` }
												: null;
										const shared = {
											key: s.name,
											name: s.name,
											desc: s.description || "",
											checked: enabled,
											disabled: isPreset || busy || loading,
											onToggle: (v) => embed ? toggleSession(s.name, v) : toggleWorkspace(s.name, v),
											tag: isPreset ? (s.preset?.label ?? "preset") : packageTag(view.packages ?? [], s.name),
											warn,
										};
										return h(SkillCard, shared);
									})),
									pages > 1
										? react.createElement("div", { className: "dskm_pager" },
											react.createElement("button", { className: "dskm_btn", disabled: cur <= 0, onClick: () => setPage(cur - 1) }, "‹ 上一页"),
											react.createElement("span", { className: "dskm_legend" }, `第 ${cur + 1} / ${pages} 页（共 ${all.length} 个）`),
											react.createElement("button", { className: "dskm_btn", disabled: cur >= pages - 1, onClick: () => setPage(cur + 1) }, "下一页 ›")
										)
										: null
								);
							})()
						)
			);
		}
		// ---------- conversation view tab (like Trajectory) ----------
		// A full session-level page tab beside Chat/Trajectory: edit which
		// global skills this session uses. By default the session follows the
		// workspace (all workspace-enabled skills are on); toggling any skill
		// pins an explicit subset, and re-enabling everything restores follow.
		function SkillView(props) {
			const { useSession } = props;
			const sessionId = useSession((s) => s?.sessionId ?? "");
			if (!sessionId) return null;
			return react.createElement(PanelBoundary, null,
				react.createElement(WorkspaceSkillsPanel, { initialSessionId: sessionId, embed: true }));
		}
		// 当前会话 id —— 面板的「工作区」下拉要默认定位到"我正在看的那个会话"。
//
// dsh 0.2 的客户端 sessions.list 快照是 { ids, byId, phase, projectionsBySession }，
// **没有 current 字段**（旧代码读它，于是恒为空，面板总是没有当前工作区）。
// 官方口径（dsh-client-ui-workspace）是从 byId 里找被主视图 retain 的那一行。
const skillManagerCurrentSessionId = (snapshot) => {
	const rows = snapshot?.byId ?? {};
	const ids = Array.isArray(snapshot?.ids) && snapshot.ids.length ? snapshot.ids : Object.keys(rows);
	for (const id of ids) {
		const row = rows[id];
		if ((row?.retainedBy?.mainView ?? 0) > 0) return row?.id ?? id;
	}
	return "";
};
const inject = ["slots", "sessions"];
		function apply(ctx) {
			ctx.effect?.(() => subscribeSkillChanges(change => refreshSessionCandidates(ctx, change)),
				"skill-manager: refresh saved session candidates");
			// The settings panel is a root-scope surface, so it cannot receive
			// the conversation session kit; read the current session id from the
			// client sessions store directly and hand it down so the workspace
			// picker resolves "the workspace of the session I'm looking at".
			const CurrentSessionPanel = ({ presentation }) => {
				const [sessionId, setSessionId] = useState("");
				useEffect(() => {
					const listen = () => {
						const cur = skillManagerCurrentSessionId(ctx.sessions?.list?.getSnapshot?.());
						setSessionId(cur ?? "");
					};
					listen();
					const dispose = ctx.sessions?.list?.subscribe?.(listen) ?? null;
					return () => { if (dispose) dispose(); };
				}, []);
				return react.createElement(PanelBoundary, null,
					react.createElement(SkillManagerPanel, { initialSessionId: sessionId, presentation }));
			};
			const SettingsPanel = () => react.createElement(CurrentSessionPanel, { presentation: "settings" });
			const LibraryPanel = () => react.createElement(CurrentSessionPanel, { presentation: "panel" });
			ctx.slots.inject("settings.section", () => ctx.slots.register({
				name: "settings.section",
				id: "skill-manager",
				order: 30,
				label: "技能管理",
			}, SettingsPanel));
			ctx.slots.inject("conversation.view", () => ctx.slots.register({
				name: "conversation.view",
				id: "skill-manager",
				order: 20,
				label: "技能",
			}, SkillView));
			// 原生页面必须先注册，侧栏行的 id 与 main 的 key 一致。
			let mainReady = false, sidebarReady = false, disposeEntry = null;
			const leavePanel = () => {
				try {
					const layout = ctx.get?.("layout") ?? ctx.layout;
					if (layout?.panelInfo?.getSnapshot?.().activePanelId === "skill-manager") layout.selectPanel(null);
				} catch (error) { console.warn("[skill-manager] 退出页面失败", error); }
			};
			const SkillIcon = () => react.createElement("svg", { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, "aria-hidden": true },
				react.createElement("path", { d: "M4 4.5h6a3 3 0 0 1 3 3v13a4 4 0 0 0-4-2H4zM13 7.5a3 3 0 0 1 3-3h4v14h-3a4 4 0 0 0-4 2M7 8h3M7 11h3M16 8h1M16 11h1" }));
			const syncEntry = () => {
				if (mainReady && sidebarReady && !disposeEntry) {
					disposeEntry = ctx.slots.register({ name: "sidebar.panellist", id: "skill-manager", order: 35, label: "技能库" }, SkillIcon);
				} else if ((!mainReady || !sidebarReady) && disposeEntry) {
					leavePanel(); disposeEntry(); disposeEntry = null;
				}
			};
			ctx.slots.inject("main", () => {
				const dispose = ctx.slots.register({ name: "main", key: "skill-manager" }, LibraryPanel);
				mainReady = true; syncEntry();
				return () => { leavePanel(); mainReady = false; syncEntry(); dispose(); };
			});
			ctx.slots.inject("sidebar.panellist", () => {
				sidebarReady = true; syncEntry();
				return () => { sidebarReady = false; syncEntry(); };
			});
		}

		exports.SkillManagerPanel = SkillManagerPanel;
		exports.WorkspaceSkillsPanel = WorkspaceSkillsPanel;
		exports.SkillView = SkillView;
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
