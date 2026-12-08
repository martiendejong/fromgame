// Styles of the round 2 UX layer (panels, toasts, captions, minimap, accessibility modes, safe areas, banners). Injected once by ux2.js.
export const CSS = `
/* ---- safe areas (notches) and interface scale ---- */
#ui{inset:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}
#fade{inset:calc(-1 * env(safe-area-inset-top,0px)) calc(-1 * env(safe-area-inset-right,0px)) calc(-1 * env(safe-area-inset-bottom,0px)) calc(-1 * env(safe-area-inset-left,0px))}
.zoomable,#log,#inv{zoom:calc(var(--ts,1) * var(--us,1))}
/* ---- panels ---- */
.ux2p .panel{width:min(560px,96vw)}.ux2p.wide .panel,.panel.wide{width:min(760px,96vw)}
.ux2p .ux2body{min-height:40px}
.kgrid{display:grid;grid-template-columns:1fr auto;gap:5px 14px;align-items:center;font-size:14px}
.kgrid .kb{min-width:92px;padding:4px 10px}.kgrid .kb.changed{border-color:var(--amber)}.kgrid .kb.listen{background:rgba(216,180,106,.3);border-color:var(--amber)}
.ux2warn{background:rgba(255,138,92,.12);border-left:3px solid var(--bad);padding:8px 12px;margin:0 0 10px;font-size:13px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.hsearch input{width:100%;background:rgba(0,0,0,.45);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:9px 12px;font:inherit}
.hgrid{display:grid;grid-template-columns:minmax(120px,auto) 1fr;gap:6px 16px;font-size:14px;align-items:center}.hgrid .hk{white-space:nowrap}
.sgrid2{display:grid;grid-template-columns:1fr 1fr;gap:6px 22px}.srow{display:flex;justify-content:space-between;gap:10px;border-bottom:1px solid var(--line);padding:5px 0;font-size:14px}.srow b{font-weight:600;color:#fff;text-align:right}
.tabs{display:flex;gap:8px;margin-bottom:10px}
ul.wn{margin:4px 0 0;padding-left:20px;font-size:14px;line-height:1.5}ul.wn li{margin:4px 0}
.csum{display:block;font-size:11px;letter-spacing:.05em;text-transform:none;color:var(--dim);margin-top:2px}
.tmenu .m .csum{padding-left:0}
/* ---- toasts ---- */
#toasts{position:absolute;left:50%;top:78px;transform:translateX(-50%);display:flex;flex-direction:column;gap:6px;align-items:center;pointer-events:none;z-index:9;zoom:calc(var(--ts,1) * var(--us,1));width:min(560px,92vw)}
.toast{display:flex;align-items:center;gap:10px;background:rgba(8,10,13,.86);border:1px solid var(--line);border-left:3px solid var(--amber);padding:7px 14px 7px 10px;border-radius:7px;font-size:14px;max-width:100%;box-shadow:0 4px 18px rgba(0,0,0,.45);animation:toastin .22s ease-out;transition:opacity .4s,transform .4s}
.toast.out{opacity:0;transform:translateY(-6px)}
.toast .ti{flex:0 0 20px;height:20px;display:flex}.toast .ti svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.toast.item{border-left-color:var(--good)}.toast.item .ti{color:var(--good)}.toast.achievement{border-left-color:#f0c36a}.toast.achievement .ti{color:#f0c36a}.toast.save{border-left-color:var(--fuel)}.toast.save .ti{color:var(--fuel)}.toast.hint{border-left-color:#8aa4b8}.toast.hint .ti{color:#8aa4b8}.toast.system .ti{color:var(--amber)}
@keyframes toastin{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}
/* ---- sound captions ---- */
#ux2caps{position:absolute;right:14px;bottom:56px;display:flex;flex-direction:column;gap:4px;align-items:flex-end;pointer-events:none;z-index:7;zoom:calc(var(--ts,1) * var(--us,1))}
.cap{display:flex;align-items:center;gap:8px;background:rgba(0,0,0,.74);padding:4px 11px;border-radius:5px;font-size:15px;color:#e8e2d4;text-shadow:0 1px 2px #000;animation:toastin .18s ease-out}
.cap .ar{font-style:normal;font-weight:700;color:var(--amber);font-size:20px;line-height:1;min-width:20px;text-align:center}
/* ---- minimap ---- */
#minimapx{position:absolute;inset:12px 14px auto auto;width:auto;height:auto;border-radius:50%;pointer-events:none;z-index:4;box-shadow:0 0 0 1px rgba(0,0,0,.6),0 4px 18px rgba(0,0,0,.5)}
body.touch #minimapx{inset:100px 12px auto auto}
/* ---- banners ---- */
#ux2off,#ux2gl{position:fixed;left:0;right:0;top:0;z-index:1200;text-align:center;font:13px/1.35 system-ui,sans-serif;padding:6px 12px;pointer-events:none}
#ux2off{background:rgba(120,70,20,.94);color:#fff3e0}#ux2gl{background:rgba(110,24,24,.96);color:#fff;font-size:15px;padding:12px}
#ux2rot{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);background:rgba(8,10,13,.9);border:1px solid var(--amber);color:#fff;border-radius:18px;padding:7px 16px;font-size:13px;z-index:50;text-align:center;max-width:90vw}
#ux2perf{position:fixed;left:6px;top:6px;z-index:1500;background:rgba(0,0,0,.7);color:#9f9;font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;padding:3px 7px;border-radius:4px;pointer-events:none;max-width:96vw}
/* ---- tap targets on touch ---- */
body.touch #promptx{pointer-events:auto;cursor:pointer;padding:10px 18px 10px 12px;font-size:16px}
body.touch .btn,body.touch .tmenu .m{min-height:44px}
/* ---- high contrast ---- */
html.hc{--dim:#e4e4e4;--line:#fff;--amber:#ffd84a;--glass:#000;--glass2:#000;--ink:#fff}
html.hc .panel,html.hc #dlg,html.hc #journal,html.hc #inv,html.hc #summary,html.hc #map{background:#000!important;border:2px solid #fff!important}
html.hc .l,html.hc #subs .s,html.hc #promptx,html.hc .toast,html.hc .cap,html.hc #ux2rot{background:#000!important;border:1px solid #fff;color:#fff}
html.hc .bar{height:11px;box-shadow:0 0 0 2px #fff}
html.hc #hudx .tl::before{background:radial-gradient(ellipse at 20% 30%,rgba(0,0,0,.95),rgba(0,0,0,0) 78%)}
html.hc kbd.k{background:#000;border-color:#fff;color:#fff}
html.hc .btn,html.hc .tmenu .m,html.hc .diff,html.hc button{border-color:#fff}
html.hc .btn:focus-visible,html.hc button:focus-visible,html.hc input:focus-visible,html.hc select:focus-visible,html.hc .diff:focus-visible{outline:3px solid #ffd84a!important;outline-offset:2px}
html.hc .dim,html.hc .brow,html.hc #hudx .clock .sub{color:#e4e4e4}
html.hc #compassx{filter:contrast(1.5) brightness(1.25) drop-shadow(0 0 2px #000)}
html.hc #title .tmenu .m{background:rgba(0,0,0,.8)}
/* ---- larger prompt text ---- */
html.lp #promptx{font-size:22px!important;padding:10px 22px 10px 12px!important;border-radius:26px;border:2px solid var(--amber)}
html.lp #promptx kbd.k{font-size:18px;min-width:32px;padding:3px 9px}
html.lp .toast,html.lp .cap{font-size:18px}
/* ---- dyslexia friendly font stack (system fonts only: the CSP allows no web fonts) ---- */
html.dys body,html.dys button,html.dys input,html.dys select,html.dys textarea,html.dys .panel,html.dys #log,html.dys #subs,html.dys #promptx{font-family:'OpenDyslexic','Atkinson Hyperlegible','Lexend','Verdana','Tahoma','Trebuchet MS',sans-serif!important;letter-spacing:.035em;word-spacing:.12em;line-height:1.55}
html.dys .l,html.dys #subs .s{font-style:normal}
@media (max-width:760px){#toasts{top:64px}.sgrid2{grid-template-columns:1fr}#ux2caps{bottom:210px}.kgrid{font-size:13px}.hgrid{grid-template-columns:1fr}}
`;
