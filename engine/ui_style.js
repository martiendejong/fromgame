// Stylesheet for the polished UI layer (ui_plus.js and friends). Injected once as a <style> tag (inline style is allowed by the CSP).
export const CSS = `
:root{--ts:1;--amber:#d8b46a;--glass:rgba(10,12,15,.78);--glass2:rgba(16,19,24,.9);--line:rgba(232,226,212,.16);--hp:#d9534f;--hp2:#8c2f2c;--torch:#f0c36a;--ammo:#c9c3b2;--fuel:#7fb2d6;--tal:#9fd9ff;--good:#8fd6a0;--bad:#ff8a5c}
.cb{--hp:#e69f00;--hp2:#8a5d00;--torch:#f0e442;--fuel:#0072b2;--tal:#56b4e9;--good:#56b4e9;--bad:#e69f00}
.cb .hpbar i{background:repeating-linear-gradient(45deg,var(--hp) 0 6px,var(--hp2) 6px 9px)}
.rm *,.rm *::before,.rm *::after{animation:none!important;transition-duration:.01ms!important;scroll-behavior:auto!important}
.vh{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;margin:-1px;padding:0;border:0}
#fxq{display:none!important}
.zoomable,#log,#inv{zoom:var(--ts)}
.sr-only{position:absolute;left:-9999px}
/* ---- legacy HUD becomes screen-reader/test only text; the new HUD draws from the same state ---- */
#hud #clock,#hud #compass,#hud #stats,#hud #obj{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
#prompt{opacity:0!important;pointer-events:none}
/* ---- generic ---- */
.upx button,.upx .btn{font-family:inherit}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:rgba(232,226,212,.07);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:9px 16px;cursor:pointer;font:inherit;letter-spacing:.04em;transition:background .15s,border-color .15s,transform .1s}
.btn:hover,.btn:focus-visible{background:rgba(216,180,106,.16);border-color:var(--amber);outline:none}
.btn:active{transform:translateY(1px)}
.btn.pri{background:rgba(216,180,106,.2);border-color:rgba(216,180,106,.6)}
.btn[disabled]{opacity:.4;cursor:default}
kbd.k{display:inline-block;min-width:22px;padding:1px 6px;text-align:center;border:1px solid rgba(232,226,212,.55);border-bottom-width:3px;border-radius:5px;background:rgba(0,0,0,.45);font:600 12px/1.4 system-ui,'Segoe UI',sans-serif;color:#fff}
.modal{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(3,4,6,.62);backdrop-filter:blur(3px);z-index:40;padding:16px}
.panel{background:var(--glass2);border:1px solid var(--line);border-radius:10px;box-shadow:0 20px 60px rgba(0,0,0,.6);padding:22px 26px;max-height:92vh;overflow:auto;width:min(620px,96vw)}
.panel h2{margin:0 0 14px;font-weight:normal;letter-spacing:.18em;text-transform:uppercase;font-size:18px;color:var(--amber)}
.panel h3{margin:18px 0 6px;font-weight:normal;letter-spacing:.14em;text-transform:uppercase;font-size:12px;color:var(--dim);border-bottom:1px solid var(--line);padding-bottom:4px}
.rowx{display:flex;align-items:center;gap:12px;margin:8px 0}.rowx label{flex:0 0 38%;font-size:14px}.rowx .v{flex:0 0 52px;text-align:right;color:var(--dim);font-size:12px;font-variant-numeric:tabular-nums}
.rowx input[type=range]{flex:1;accent-color:var(--amber);min-width:0}
.rowx select{flex:1;background:#1a1d22;color:var(--ink);border:1px solid var(--line);border-radius:5px;padding:6px}
.sw{position:relative;width:42px;height:22px;flex:0 0 42px}.sw input{opacity:0;position:absolute;inset:0;margin:0;cursor:pointer;z-index:1}.sw i{position:absolute;inset:0;border-radius:11px;background:#2a2e35;border:1px solid var(--line);transition:background .2s}.sw i::after{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#bbb;transition:transform .2s,background .2s}.sw input:checked+i{background:rgba(216,180,106,.45)}.sw input:checked+i::after{transform:translateX(20px);background:#fff}
.sw input:focus-visible+i{outline:2px solid var(--amber)}
.btnrow{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px;justify-content:flex-end}
/* ---- title ---- */
#title{background:linear-gradient(90deg,rgba(3,4,6,.88) 0,rgba(3,4,6,.62) 34%,rgba(3,4,6,.12) 68%,rgba(3,4,6,.3) 100%),radial-gradient(ellipse at 60% 45%,rgba(4,6,9,0) 0,rgba(2,3,5,.7) 100%);z-index:20;overflow:hidden;align-items:stretch;justify-content:stretch;padding:0;text-align:left}
#title .mist{position:absolute;inset:-10%;background:radial-gradient(40% 20% at 20% 80%,rgba(190,200,205,.12),transparent 70%),radial-gradient(45% 22% at 75% 85%,rgba(190,200,205,.1),transparent 70%);animation:drift 40s ease-in-out infinite alternate;pointer-events:none}
@keyframes drift{from{transform:translateX(-4%)}to{transform:translateX(4%)}}
#title .grain{position:absolute;inset:0;pointer-events:none;opacity:.07;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/></filter><rect width='160' height='160' filter='url(%23n)'/></svg>")}
#title .tw{position:relative;display:flex;flex-direction:column;justify-content:center;height:100%;padding:0 min(8vw,110px);max-width:640px}
#title h1{font-size:min(22vw,150px);letter-spacing:.34em;margin:0 0 0 -.05em;font-weight:normal;line-height:1;color:#f1e8d0;text-shadow:0 2px 0 rgba(0,0,0,.55),0 0 34px rgba(0,0,0,.85),0 0 90px rgba(0,0,0,.6)}
#title .tag{color:var(--amber);letter-spacing:.32em;text-transform:uppercase;font-size:12px;margin:8px 0 26px 4px;opacity:.9}
#title #sub{max-width:460px;color:#cfc8b6;font-size:14px;margin:0 0 22px 4px;text-shadow:0 1px 4px #000}
#title #ctl{display:none}
.tmenu{display:flex;flex-direction:column;gap:6px;align-items:flex-start}
.tmenu .m{background:none;border:none;border-left:2px solid transparent;color:var(--ink);font:inherit;font-size:20px;letter-spacing:.12em;text-transform:uppercase;padding:7px 18px;cursor:pointer;text-align:left;text-shadow:0 1px 6px #000;transition:padding .18s,border-color .18s,color .18s;min-width:240px}
.tmenu .m:hover,.tmenu .m:focus-visible{border-left-color:var(--amber);padding-left:28px;color:#fff;outline:none;background:linear-gradient(90deg,rgba(216,180,106,.16),transparent)}
.tmenu .m[hidden]{display:none}
#title .foot{position:absolute;left:min(8vw,110px);right:20px;bottom:14px;display:flex;justify-content:space-between;gap:12px;color:var(--dim);font-size:12px;flex-wrap:wrap}
#title .foot a,#title .foot button{color:var(--dim);background:none;border:none;font:inherit;cursor:pointer;text-decoration:underline;padding:0}
#blang{font-size:12px!important;min-width:0!important;letter-spacing:.1em!important;margin-top:10px;opacity:.7}
/* ---- HUD ---- */
#hudx{position:absolute;inset:0;pointer-events:none;z-index:5}
#hudx .tl::before{content:'';position:absolute;inset:-14px -34px -16px -18px;background:radial-gradient(ellipse at 20% 30%,rgba(0,0,0,.55),rgba(0,0,0,0) 72%);z-index:-1;pointer-events:none}
#hudx .tl{position:absolute;z-index:0;isolation:isolate;left:16px;top:14px;display:flex;flex-direction:column;gap:7px;width:min(250px,44vw)}
.bar{position:relative;height:7px;border-radius:4px;background:rgba(0,0,0,.55);box-shadow:0 0 0 1px rgba(232,226,212,.14);overflow:hidden}
.bar i{display:block;height:100%;width:100%;border-radius:4px;transition:width .25s}
.hpbar i{background:linear-gradient(90deg,var(--hp2),var(--hp))}
.hpbar.low{animation:pulse 1s infinite}
@keyframes pulse{50%{box-shadow:0 0 0 1px var(--hp),0 0 10px var(--hp)}}
.brow{display:flex;align-items:center;gap:8px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#cfc8b6;text-shadow:0 1px 3px #000}
.brow .bar{flex:1}.brow .n{flex:0 0 38px}.brow .x{flex:0 0 34px;text-align:right;font-variant-numeric:tabular-nums;color:#d8d2c0;text-shadow:0 1px 3px #000}
.torch i{background:var(--torch)}.fuel i{background:var(--fuel)}.tal i{background:var(--tal)}
.pips{display:flex;gap:3px;flex:1;flex-wrap:wrap}.pips b{width:7px;height:11px;border-radius:2px;background:var(--ammo)}.pips b.e{background:rgba(255,255,255,.12)}
#hudx .clock{display:flex;align-items:center;gap:9px;font-size:15px;text-shadow:0 1px 4px #000;margin-bottom:2px}
#hudx .clock svg{width:22px;height:22px;flex:0 0 22px}
#hudx .clock .sub{display:block;font-size:11px;color:var(--dim);letter-spacing:.08em}
#hudx .clock .nt{color:var(--bad)}#hudx .clock .sf{color:var(--good)}
#hudx .objx{font-size:13px;color:#d8c98a;text-shadow:0 1px 3px #000;margin-top:2px;max-width:min(360px,60vw)}
#compassx{position:absolute;right:auto;bottom:auto;left:50%;top:10px;transform:translateX(-50%);width:min(560px,60vw);height:62px}
#promptx{pointer-events:none;position:absolute;left:50%;bottom:150px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;background:rgba(0,0,0,.62);border:1px solid var(--line);padding:6px 14px 6px 8px;border-radius:20px;font-size:14px;text-shadow:0 1px 2px #000;transition:opacity .15s;white-space:nowrap;max-width:94vw}
#promptx[hidden]{display:none}
#promptx.plain{padding-left:14px}
#hurtx{position:absolute;inset:0;pointer-events:none;z-index:6}
#hurtx .w{position:absolute;left:50%;top:50%;width:0;height:0}
#hurtx .w i{position:absolute;left:-90px;top:-34vh;width:180px;height:70px;background:radial-gradient(ellipse at 50% 0,rgba(220,30,20,.85),rgba(220,30,20,0) 70%);transform-origin:90px 34vh;opacity:0;animation:hurtf 1.4s ease-out forwards}
.cb #hurtx .w i{background:radial-gradient(ellipse at 50% 0,rgba(240,228,66,.9),rgba(240,228,66,0) 70%)}
@keyframes hurtf{0%{opacity:1}100%{opacity:0}}
#hurtx .vig{position:absolute;inset:0;box-shadow:inset 0 0 120px 30px rgba(180,0,0,0);transition:box-shadow .4s}
#hurtx .vig.on{box-shadow:inset 0 0 120px 30px rgba(180,0,0,.45)}
#subs{position:absolute;left:50%;bottom:104px;transform:translateX(-50%);width:min(720px,94vw);text-align:center;pointer-events:none;z-index:7}
#subs .s{display:inline-block;background:rgba(0,0,0,.72);padding:6px 14px;border-radius:6px;font-size:16px;line-height:1.35;text-shadow:0 1px 2px #000;margin:2px;animation:fadein .2s}
#subs .s b{color:var(--amber);font-weight:600;margin-right:6px}#subs .s.voice{color:#f1b0a0;font-style:italic}#subs .s.radio{font-family:ui-monospace,Menlo,monospace;color:#d9c8a6}#subs .s.you{color:#cfe9d6}
@keyframes fadein{from{opacity:0;transform:translateY(4px)}}
/* ---- dialogue ---- */
#dlg{display:grid;grid-template-columns:78px 1fr;column-gap:14px;background:linear-gradient(rgba(10,12,15,.92),rgba(6,7,9,.94));border:1px solid var(--line);border-radius:10px;box-shadow:0 14px 40px rgba(0,0,0,.6);z-index:9;padding:14px 16px;top:auto!important;bottom:92px;transform:translateX(-50%)}
#dlg .portrait{grid-row:1/5;width:78px;height:78px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:bold;color:rgba(255,255,255,.92);text-shadow:0 2px 6px rgba(0,0,0,.6);border:2px solid rgba(232,226,212,.3);position:relative;overflow:hidden;align-self:start}
#dlg .portrait::after{content:'';position:absolute;inset:0;background:linear-gradient(transparent 55%,rgba(0,0,0,.45))}
#dlg #dlgname{grid-column:2;color:var(--amber);letter-spacing:.06em;margin-bottom:2px}#dlg #dlgname small{color:var(--dim);font-weight:normal;letter-spacing:.1em;text-transform:uppercase;margin-left:6px;font-size:11px}
#dlg #dlgtxt{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
#dlg #dlgtw{grid-column:2;min-height:3.9em;line-height:1.45;font-size:16px;margin-bottom:8px;white-space:pre-wrap}
#dlg #dlgtw .cur{display:inline-block;width:7px;height:1em;background:var(--amber);vertical-align:-2px;animation:blink 1s steps(2) infinite}
@keyframes blink{50%{opacity:0}}
#dlg #dlgq{grid-column:2;flex-direction:column;align-items:stretch;gap:5px}
#dlg #dlgq button{text-align:left;border-radius:5px;background:rgba(232,226,212,.06);border:1px solid var(--line);padding:6px 12px;counter-increment:ch}
#dlg #dlgq button::before{content:counter(ch);display:inline-block;width:20px;color:var(--amber);font-weight:bold}
#dlg #dlgq button:hover{background:rgba(216,180,106,.16);border-color:var(--amber)}
#dlg #dlgq{counter-reset:ch}
#dlg #dlgform{grid-column:2}#dlg #dlgform input{background:rgba(0,0,0,.5)}
#dlg .hist{grid-column:2;text-align:right;font-size:11px;color:var(--dim);margin-top:4px}
#histx .panel{width:min(640px,96vw)}
.hl{margin:5px 0;line-height:1.4;font-size:14px}.hl b{color:var(--amber)}.hl.you b{color:var(--good)}.hl.voice{color:#f1b0a0;font-style:italic}.hl .t{color:var(--dim);font-size:11px;margin-right:6px}
/* ---- journal ---- */
#journal{width:min(560px,calc(100vw - 28px))!important;max-height:80vh!important;right:14px;top:14px;background:var(--glass2)!important;border-radius:10px!important;padding:0!important;z-index:30}
.tabs{display:flex;border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--glass2);z-index:2}
.tabs button{flex:1;background:none;border:none;border-bottom:2px solid transparent;border-radius:0;padding:11px 6px;color:var(--dim);letter-spacing:.12em;text-transform:uppercase;font-size:12px}
.tabs button.on{color:var(--ink);border-bottom-color:var(--amber)}
.tbody{padding:14px 16px}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 10px}.chip{padding:2px 9px;border:1px solid var(--line);border-radius:12px;font-size:12px;color:#cfc8b6}
.chip.good{border-color:var(--good);color:var(--good)}.chip.bad{border-color:var(--bad);color:var(--bad)}
.persons{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.person{display:flex;gap:9px;align-items:center;padding:6px;border:1px solid var(--line);border-radius:7px;font-size:12px}
.person .av{flex:0 0 34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:bold;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.6)}
.person.dead{opacity:.45;text-decoration:line-through}
#board{position:static!important;inset:auto!important;width:100%;height:auto;max-height:44vh;object-fit:contain;display:block;border-radius:6px;background:radial-gradient(circle at 50% 50%,#1b1f25,#0c0e11)}
.legendrow{display:flex;gap:14px;flex-wrap:wrap;font-size:11px;color:var(--dim);margin-top:6px}.legendrow i{display:inline-block;width:18px;height:3px;vertical-align:middle;margin-right:5px}
/* ---- map ---- */
#map{z-index:30}
#map .mtools{display:flex;gap:6px;justify-content:center;margin-top:8px;flex-wrap:wrap}
#map .mtools button{padding:3px 9px;font-size:12px}#map .mtools button.on{border-color:var(--amber);background:rgba(216,180,106,.2)}
#map .legx{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;font-size:11px;color:var(--dim);margin-top:6px}
#map .legx span::before{content:'';display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px;background:var(--c)}
/* ---- summary card ---- */
#summary{width:min(560px,94vw)!important;padding:0!important;overflow:hidden;z-index:30;border-radius:12px!important}
.dawn{height:130px;position:relative;background:linear-gradient(#1c2a44 0,#7a5a6a 55%,#e8a868 100%);display:flex;align-items:flex-start;padding:18px 22px}
.dawn svg{position:absolute;left:0;right:0;bottom:0;width:100%;height:70px;z-index:1}
.dawn h3{position:relative;z-index:2;margin:0!important;font-weight:normal;font-size:26px;letter-spacing:.14em;text-transform:uppercase;text-shadow:0 2px 10px rgba(0,0,0,.6)}
.dawn small{position:absolute;z-index:2;right:20px;top:20px;color:rgba(255,255,255,.8);letter-spacing:.1em}
.sbody{padding:16px 22px 18px}
.sgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:12px}
.stat{border:1px solid var(--line);border-radius:8px;padding:8px 10px;text-align:center}.stat b{display:block;font-size:24px;font-weight:normal}.stat span{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--dim)}
.stat.bad b{color:var(--bad)}.stat.good b{color:var(--good)}
.sec{margin:10px 0 4px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--dim)}
.tbar{display:flex;align-items:center;gap:8px;font-size:12px;margin:3px 0}.tbar span{flex:0 0 140px}.tbar .bar{flex:1;height:6px}
/* ---- pause, slots ---- */
.pmenu{display:flex;flex-direction:column;gap:8px;min-width:260px;align-items:stretch}
.pmenu .btn{font-size:16px;padding:11px 20px;text-transform:uppercase;letter-spacing:.14em}
.slot{display:flex;align-items:center;gap:12px;border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin:7px 0}
.slot .nfo{flex:1;font-size:14px}.slot .nfo small{display:block;color:var(--dim);font-size:12px}
.diffs{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
.diff{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;border:1px solid var(--line);border-radius:8px;padding:11px 13px;cursor:pointer;background:rgba(232,226,212,.04);text-align:left;color:var(--ink);font:inherit}
.diff b{display:block;letter-spacing:.12em;text-transform:uppercase;font-size:13px;margin-bottom:3px}.diff span{font-size:12px;color:var(--dim)}
.diff.on,.diff:hover,.diff:focus-visible{border-color:var(--amber);background:rgba(216,180,106,.14);outline:none}
.ctrlgrid{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:14px;align-items:center}
/* ---- onboarding ---- */
#onb .rule{margin:12px 0;padding:12px 14px;border-left:3px solid var(--bad);background:rgba(255,138,92,.08);font-size:17px;line-height:1.4}
/* ---- touch ---- */
#touch{position:absolute;inset:0;pointer-events:none;z-index:8;touch-action:none;user-select:none;-webkit-user-select:none}
#touch .stick{position:absolute;left:22px;bottom:22px;width:132px;height:132px;border-radius:50%;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.25);pointer-events:auto;touch-action:none}
#touch .stick i{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px;border-radius:50%;background:rgba(255,255,255,.28);border:1px solid rgba(255,255,255,.5)}
#touch .look{position:absolute;right:0;top:15%;width:48%;bottom:0;pointer-events:auto;touch-action:none}
#touch .tb{position:absolute;width:54px;height:54px;border-radius:50%;background:rgba(10,12,15,.55);border:1px solid rgba(255,255,255,.35);color:#fff;font:600 13px system-ui,sans-serif;display:flex;align-items:center;justify-content:center;pointer-events:auto;touch-action:none;text-align:center;line-height:1.05}
#touch .tb.big{width:68px;height:68px}#touch .tb.on,#touch .tb:active{background:rgba(216,180,106,.5)}
#touch .tm{position:absolute;top:52px;right:10px;display:flex;gap:8px;pointer-events:none}#touch .tm .tb{position:static;width:42px;height:42px;font-size:11px;pointer-events:auto}
@media (max-width:760px){#hudx .tl{width:min(190px,48vw)}#compassx{width:min(300px,52vw)}#promptx{bottom:210px}#actform{display:none}#dlg{bottom:20px;width:calc(100vw - 20px)!important;grid-template-columns:56px 1fr}#dlg .portrait{width:56px;height:56px;font-size:22px}#log{bottom:150px!important}#subs{bottom:170px}#title .tw{padding:0 22px}}
body.touch #actform{left:176px!important;width:min(420px,calc(100vw - 440px))!important;bottom:8px!important}
body.touch #compassx{width:min(340px,38vw)}
body.touch #log{left:176px!important;bottom:56px!important;width:min(420px,calc(100vw - 440px))!important}
`;
