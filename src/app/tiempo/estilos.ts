/* Estilos de la sección Tiempo (diseño «Margen»): clases de tarjetas, paneles y móvil. */

export const MARGEN_CSS = `
.hoy-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(340px, 100%), 1fr)); gap: 20px; align-items: start; }
.hoy-grid > * { min-width: 0; }
/* Vista Hoy en 2 paneles (Resumen | Tareas) con minimizar/maximizar. */
.hoy-panels { display: flex; gap: 20px; align-items: flex-start; }
.hoy-panel { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
.hoy-panel-head { display: flex; align-items: center; gap: 8px; padding: 2px 2px 0; }
.hoy-rail { flex: 0 0 48px; align-self: flex-start; position: sticky; top: 12px; max-height: calc(100dvh - 24px); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 14px 0; border: 1px solid #ece3d5; border-radius: 18px; background: #fff; box-shadow: 0 6px 18px -12px rgba(28,26,23,.4); }
.hoy-rail-txt { writing-mode: vertical-rl; transform: rotate(180deg); font-size: 12px; font-weight: 600; letter-spacing: .04em; color: #6b645b; white-space: nowrap; }
@media (max-width: 860px) { .hoy-panels { flex-direction: column; } .hoy-panel { width: 100% !important; } .hoy-rail { flex-direction: row; align-self: auto; width: 100%; height: 44px; padding: 0 14px; } .hoy-rail-txt { writing-mode: horizontal-tb; transform: none; } }
/* Plan de hoy: rejilla + columna de tareas por agendar. */
.plan-wrap { display: flex; gap: 16px; align-items: flex-start; }
.plan-side { flex: 0 0 288px; display: flex; flex-direction: column; gap: 8px; position: sticky; top: 12px; max-height: calc(100dvh - 24px); overflow-y: auto; }
.plan-days { display: flex; gap: 5px; flex-wrap: wrap; }
@media (max-width: 820px) { .plan-wrap { flex-direction: column-reverse; } .plan-side { flex: none; width: 100%; position: static; max-height: none; } }
/* Editor de tarea a 2 columnas en pantallas anchas (se apila en móvil). */
.td-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 32px; align-items: start; }
.td-grid > .td-col { min-width: 0; display: flex; flex-direction: column; }
@media (max-width: 760px) { .td-grid { grid-template-columns: 1fr; } }
.margen-root a:hover { color: #b4653a; }
.margen-root input, .margen-root select { font-family: inherit; font-size: inherit; color: inherit; }
.margen-root input:focus-visible, .margen-root select:focus-visible { outline: 2px solid #b4653a; outline-offset: 2px; }
.margen-root input[type=range] { -webkit-appearance: none; appearance: none; background: transparent; }
.margen-root input[type=range]::-webkit-slider-runnable-track { height: 4px; background: #e2d9cb; border-radius: 999px; }
.margen-root input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 26px; height: 26px; margin-top: -11px; border-radius: 999px; background: #faf7f1; border: 1.5px solid #1c1a17; box-shadow: 0 2px 8px rgba(28,26,23,.16); cursor: grab; }
.margen-root input[type=range]::-moz-range-track { height: 4px; background: #e2d9cb; border-radius: 999px; }
.margen-root input[type=range]::-moz-range-thumb { width: 24px; height: 24px; border-radius: 999px; background: #faf7f1; border: 1.5px solid #1c1a17; }
.margen-root input[type=text]:hover { border-bottom-color: #ddd4c6 !important; }
.margen-root ::selection { background: #ecd9cb; }
/* Con el nav como barra fija abajo (≤700px), los elementos anclados abajo suben para no taparse. */
@media (max-width: 700px) {
  .t-abovenav { bottom: calc(92px + env(safe-area-inset-bottom)) !important; }
  .t-tabs { overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none; max-width: 100%; }
  .t-tabs::-webkit-scrollbar { display: none; }
  .t-tabs > div, .t-tabs > button { padding: 8px 14px !important; font-size: 13px !important; }
}
@media (max-width: 640px) {
  .tiempo-body { padding: 14px 12px 24px !important; }
  .tiempo-sub { gap: 10px !important; }
  .hoy-grid { gap: 12px !important; }
  .hoy-grid > *, .t-card { padding: 18px !important; border-radius: 20px !important; }
  .t-hero { font-size: 56px !important; line-height: .9 !important; }
  .t-clock { font-size: 24px !important; }
  .t-daychip { min-width: 0 !important; }
  /* Filas del día / de tareas: el nombre ocupa la 1ª línea; hora y botones bajan a la 2ª (no se aplasta el título). */
  .t-dayrow { flex-wrap: wrap !important; row-gap: 7px !important; }
  .t-dayrow-name { flex-basis: 62% !important; white-space: normal !important; }
  .t-dayrow > button { min-height: 32px; }
  /* Etiquetas de energía: sólo cada 3 horas en móvil (no se enciman). */
  .nrg-lbl-min { visibility: hidden; }
}
@media (max-width: 400px) {
  .t-hero { font-size: 46px !important; }
  .hoy-grid > *, .t-card { padding: 15px !important; }
}
`
