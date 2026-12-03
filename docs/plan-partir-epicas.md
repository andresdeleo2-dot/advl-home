# Plan: partir `EpicasDashboard.tsx` en piezas

*Armado el 2026-12-03 sobre el commit e131269.*

**Avance:** Paso 0 y Paso 1 hechos (f3ae69d). Paso 2 hecho en su parte de datos (74a53a5, ver su nota). Paso 3 partido en 3a, 3b y 3c; hechos el 3a (acciones de tarea, 22cdf23), el 3b (ficha y editor de la tarea, f76ff3a) y el 3c (ficha suelta para Mi día y Roadmap, db55fe1). Paso 4: hechos el 4.0 (piezas de fila compartidas, 77c04d6) el Backlog (99a5a58), el Resumen (6523bc0), la Semana (8b48afa), el Enfoque de hoy (72877b6), la Épica destacada (07986ad), el Cierre del día (bccacf4), la Revisión semanal (d11d6e1) y los popups (327215b). Paso 5 hecho: editor de épica (356b18f), panorama y lista (2defb20) y efectos (3531b8c). **Plan terminado: `EpicasDashboard.tsx` quedó en 698 líneas (empezó en 12,750).**

## Por qué

- `src/components/EpicasDashboard.tsx` tiene **12,750 líneas**. Casi todo (líneas 142 a 12,363) es **un solo componente** con 186 `useState`, 40 `useEffect`, 28 `useMemo` y unas 45 funciones `render…` que comparten todo ese estado.
- Cada cambio a Épicas obliga a Claude a buscar y leer pedazos grandes de ese archivo. Eso es lo que más tokens gasta, y también lo que más se equivoca, porque una variable sirve para varias vistas.
- **Mi día (`/dia`) y Roadmap cargan el archivo completo** (`lazy(() => import('@/components/EpicasDashboard'))`) solo para mostrar la ficha de una tarea. Separar la ficha hace que esas páginas abran más rápido.

## Cómo está hoy (mapa por líneas)

| Pedazo | Líneas | Tamaño aprox. |
|---|---|---|
| Estado y acciones base (épicas, toast, `patchEpic`, deshacer, cierre de día y semana) | 142–1,422 | 1,280 |
| Filtros, estimados, siguiente paso, objetivos, iniciativas, chips de feature | 1,422–3,700 | 2,280 |
| Filas de tarea, menús, calendario del mes, tira de días, filas del plan | 3,700–5,163 | 1,460 |
| Plan de la semana, sprint y ajuste | 5,189–6,002 | 810 |
| Tabla por día y filtros del tablero | 6,002–6,233 | 230 |
| Resumen | 6,233–6,829 | 600 |
| Enfoque de hoy | 6,829–7,604 | 775 |
| Buscador, tablero, backlog y tabla de épicas | 7,604–8,240 | 640 |
| **Editor completo y ficha de la tarea** | 8,240–9,370 | 1,130 |
| Detalle maestro | 9,370–9,538 | 170 |
| Pantalla principal: enfoque, backlog, resumen, selector, **épica destacada** (9,673–10,575), lista | 9,538–10,723 | 1,190 |
| Popups: objetivos, burndown, vistazo de épica, subtarea, persona, **cierre del día** | 10,723–12,363 | 1,640 |
| Piezas sueltas al final: `CapturaDia`, `TopBar`, `sortRows`, presets, `ProgressSlider`, `RichText`, íconos | 12,364–12,750 | 390 |

Lo que ya está separado: `epicas/core.tsx` (constantes y funciones puras), `FeatureLinks`, `SiguientePaso`, `RevisionSemanal`, `ActividadTarea`, `FocusSession`.

## La idea

1. **Mover el código tal cual, sin reescribirlo.** Cada paso es «cortar y pegar», más los ajustes mínimos para que compile. Nada de mejoras mientras se parte.
2. **Un «contexto» con lo que todas las vistas comparten.** Las funciones `render…` no se pueden sacar solas porque leen el estado del componente. Primero se pasa lo común a un hook (`useEpicas`) que se reparte por un contexto (`EpicasCtx`). Así cada vista lo pide directo, sin pasar 30 props.
3. **Cada vista se queda con su propio estado.** Por ejemplo, `planSort` y `planFilter` se van con el Enfoque, y `boardSort` y `boardView` con el tablero. Así el archivo principal deja de tener 186 `useState`.
4. **Un paso = un commit = una publicación.** Después de cada paso: `npx tsc --noEmit` y `next build`, recorrer la lista de prueba de abajo, `git push origin HEAD:main`, y Andrés lo revisa en vivo.

## Pasos

### Paso 0 · Red de seguridad (corto)
- Medir antes: tamaño del archivo que baja `/dia` y `/epicas` (salida de `next build`) y cuántas líneas tiene cada archivo.
- Escribir la lista de prueba a mano (abajo) y, si conviene, un script de Playwright de humo que abra `/epicas`, `/dia` y `/roadmap` y revise que no haya errores en la consola. Hoy no hay pruebas automáticas.
- **Mientras dure el plan, nada de funciones nuevas en Épicas**, o se hacen después de que su pieza ya esté separada.

### Paso 1 · Lo que no tiene estado (fácil, sin riesgo)
- Sacar las piezas del final a `src/components/epicas/`: `CapturaDia.tsx`, `TopBar.tsx`, `ui.tsx` (`ProgressSlider`, `RichText`, íconos, `goldBtn`) y `orden.ts` (`sortRows`, `SORT_KEYS`, `nextSort`, `EST_PRESETS`, `TIME_PRESETS`, `fmtEst`, `parseEst`).
- Buscar dentro del componente las funciones que **no** usan estado (formatos, cálculos de fechas) y pasarlas a `core.tsx` o a `src/lib`.
- Resultado: unas 500 a 800 líneas menos, sin cambiar nada de lo que se ve.

### Paso 2 · El contexto compartido (la pieza clave)
- Crear `epicas/useEpicas.ts` con: `epics`/`setEpics`, la carga y recarga, `patchEpic`, `snapshot`/`restore`, `showToast`/`undoToast`, `today`, y las acciones de tarea que usan casi todas las vistas (planear para un día, cambiar estado, prioridad, avance, archivar, mover de épica).
- Crear `epicas/EpicasCtx.tsx` con el contexto y con `abrirTarea(eId, tid)` y `abrirPersona(...)`, porque la ficha se abre desde casi todos lados.
- `EpicasDashboard` usa el hook y envuelve todo con el contexto. Todavía no se mueve ninguna vista.
- Riesgo: es el paso más delicado, porque `patchEpic` es el único punto de escritura (historial de plan, sincronización con `tareas`, deshacer). Se mueve sin cambiar una línea de su lógica.

> **Cómo quedó (2026-12-03):** el hook y el contexto viven juntos en `epicas/useEpicas.ts` (`useEpicas`, `EpicasCtx`, `useEpicasCtx`, el tipo `Snap`). Tiene las épicas, `loadEpics` con sus dos efectos (al montar y al volver a la pestaña), los 17 `xReady`, `patchEpic`, `snapshot`/`restore`/`undoToast`, `showToast` y el aviso. Estas funciones ahora son estables (`useCallback` con `[]`): solo leen refs y setters, y ninguna lista de dependencias las usaba, así que no cambia el comportamiento. `today`, las acciones de tarea, `abrirTarea` y `abrirPersona` **no** se movieron todavía, porque dependen de estado de pantalla (`taskView`, `featuredId`…). Se pasan al contexto en el Paso 3, cuando la ficha sea la primera pieza que las necesite desde fuera.

### Paso 3 · La ficha de la tarea (el que más se nota)
- `renderEditor` + `renderTaskDetail` + el popup de subtarea → `epicas/FichaTarea.tsx`, con su estado (`taskDraft`, `taskEditTarget`, `fichaTam`, etc.).
- Crear `epicas/FichaSuelta.tsx`: la ficha con su propio `EpicasCtx`, sin la página. Es la que hoy se logra montando todo el dashboard con `ficha=`.
- Cambiar `DiaClient.tsx` y `RoadmapClient.tsx` para que hagan `lazy(() => import('@/components/epicas/FichaSuelta'))`, respetando el mismo contrato `FichaEmbebida`, incluida la promesa de escrituras en `onClose`.
- Resultado: `/dia` y `/roadmap` bajan mucho menos código, y la ficha se puede mejorar sin abrir el archivo gigante.

> **Corrección al medir (2026-12-03):** `renderEditor` es el editor de la **épica**, no el de la tarea. El editor completo de la tarea es JSX suelto en el `return` (`{taskEdit && …}`, unas 580 líneas), y la ficha (`renderTaskDetail`, unas 725) usa 54 acciones de tarea que también usa el resto de la página. Por eso el Paso 3 se parte en tres:
>
> - **3a · Acciones de tarea (hecho):** `epicas/useAccionesTarea.tsx`, con `useAccionesTarea(datos, ui)` y 61 funciones (unas 600 líneas, idénticas al original). `ui` es el estado de pantalla que leen o cambian (25 valores: `today`, `viewDate`, `setTaskEdit`, `setTaskDraft`, `draftCacheRef`, `setPrioMenu`…). Para poder crearlo temprano se subieron `activeEpics`, `draftCacheRef` y `editOpenSnapshotRef`; un chequeo con el compilador confirma que nada se usa antes de declararse al pintar. `FEATURE_COLORS` pasó a `estilos.tsx`.
> - **3b · La ficha y el editor de la tarea (hecho):** el bloque suelto del final del JSX (popup de subtarea, ficha, ficha de persona y editor completo de la tarea) se envolvió primero en `renderFicha()` sin tocar su contenido. Después `renderFicha`, `renderTaskDetail`, `closeTaskEdit`, `saveTask`, `deleteTask`, `patchSubtask` y `baselineDraft` (unas 1,500 líneas idénticas al original) pasaron a `epicas/FichaTarea.tsx`, con `useFichaTarea(datos, acciones, ui)`. Como en el 3a, no guarda estado propio: `ui` (tipo `UiFicha`) trae los 44 valores de pantalla que lee o cambia (`taskView`, `taskEdit`, `taskDraft`, `subPop`, `personaDetail`, `fichaTam`, `focus`, `logExpanded`, `newComment`…). El hook se crea justo antes del `return`; un chequeo con la API de TypeScript que sigue las llamadas confirma que nada lo usa antes al pintar (y se probó que sí detecta un uso adelantado).
> - **3c · FichaSuelta (hecho):** `epicas/FichaSuelta.tsx` = `useEpicas` + `useAccionesTarea` + `useFocoEpicas` + `useFichaTarea` con el estado que piden `UiAcciones` y `UiFicha` (mismos tipos y valores iniciales; el estado de página que la ficha sólo limpia, como `setBacklogSel` o `setPlanSel`, es de relleno). Copia tal cual los efectos que en modo ficha sí corrían en Épicas: tamaño de ficha guardado, «esperando desde», personas, avance pendiente al desmontar, cambio de día, foco atrapado en el diálogo, objetivos cumplidos, reinicio de enlaces al cambiar de tarea, borrador del editor, aviso de cierre con la promesa de escrituras, y Escape (subtarea → editor con `closeTaskEdit` → ficha). Para no duplicar, la sesión de foco pasó a `epicas/useFocoEpicas.ts` y el aviso flotante a `AvisoFlotante` (`ui.tsx`); Épicas usa los mismos. `DiaClient` y `RoadmapClient` hacen `lazy(() => import('@/components/epicas/FichaSuelta'))` con el mismo contrato `FichaEmbebida`. **Medido:** al abrir una tarea, Mi día baja 58 kB gzip en vez de 183 kB (−68 %) y Roadmap 64 kB en vez de 182 kB (−65 %).
>   - Ojo: si se agrega a Épicas un efecto o un popup que deba funcionar también en la ficha de Mi día o Roadmap, hay que ponerlo también en `FichaSuelta` (o, mejor, en una de las piezas compartidas).

### Paso 4 · Una vista por archivo (de una en una, en este orden)
Cada vista se lleva sus `render…`, su estado de filtros y orden y sus efectos:

1. `vistas/Backlog.tsx`: backlog, edición tipo Excel, edición en bloque, tablero y tabla de épicas (unas 640 líneas).
2. `vistas/Resumen.tsx`: resumen semanal (unas 600).
3. `vistas/PlanSemana.tsx`: semana, sprint y ajuste (unas 810).
4. `vistas/EnfoqueHoy.tsx`: enfoque, tira de días, calendario del mes, filas del plan, esperando y hechas (unas 1,500).
5. `vistas/EpicaDestacada.tsx`: la épica destacada, objetivos, iniciativas, rutinas y archivadas (unas 1,700).
6. `vistas/CierreDia.tsx`: el cierre del día con su vistazo y su popup (unas 600).
7. `popups/*`: objetivos, burndown, vistazo de épica y persona.

Las filas, chips y menús que usan varias vistas (`renderTaskRow`, `renderPlanRow`, `renderPrioPopover`, `renderRowMenu`, `renderMonthPopover`, chips de feature e iniciativa) se vuelven componentes en `epicas/ui/` la primera vez que una vista ya separada los necesite.

> **Cómo va (2026-12-03):**
> - **4.0 · Piezas de fila compartidas (hecho, 77c04d6):** al medir, 45 funciones (unas 840 líneas) las usan dos o más vistas; si se movían con la primera vista quedaban en el archivo equivocado. Pasaron a `epicas/FilasTarea.tsx` (`useFilasTarea(datos, acciones, ficha_, ui)`), menos 5 que se usan **al pintar** antes de crear el hook (`taskDays`, `isStuck`, `isCarried`, `stuckReason`, `inScope`, que usan `planItems` y otros `useMemo`). Esas se quedan en el principal y el hook las recibe por `ui`.
> - **Lección:** el primer intento rompió el pre-pintado de `/epicas` («Cannot access 'taskDays' before initialization»). El chequeo de orden trataba como «no se ejecuta al pintar» cualquier función anidada, pero los `forEach`/`map` dentro de un `useMemo` sí se ejecutan. Ahora es conservador: sólo cuenta como diferido lo que va en `useCallback`/`useEffect`/temporizadores o en un atributo JSX (`onClick`…). Además, **siempre correr `next build`** (pre-pinta `/epicas` con datos reales) antes de publicar.
> - **4.1 · Backlog (hecho, 99a5a58):** `epicas/VistaBacklog.tsx` (`useVistaBacklog`): `renderBacklog`, `renderBoard`, el arrastre de tarjetas, `newTaskFromBacklog`, filtros de feature/iniciativa y `elegirBoardSort`. Con él se mudó el estado que sólo usa él (`boardDrag`, `boardOverCol`, `boardDropIdx`, `boardDragRef`, `backlogEdit`, `editCell`); los filtros del backlog se quedan en el principal porque las preferencias guardadas los leen y escriben.
> - **4.2 · Resumen (hecho, 6523bc0):** `epicas/VistaResumen.tsx` (`useVistaResumen(filasTarea, ui)`): `renderPlanResumen` y sus tres estados propios (`faltanOpen`, `faltanView`, `movidasOpen`). Sólo pide 9 valores por `ui`.
> - **4.3 a 4.8 (hechos):** `VistaSemana` (planner, ajuste y sprint con su arrastre), `VistaHoy` (Enfoque de hoy con filas del plan, arrastre por manija, acciones en bloque y tira de días), `EpicaDestacada` (objetivos, features, iniciativas, rutinas y filas de la épica), `CierreDia`, `CierreSemana` (hoja de la Revisión semanal y sus arreglos) y `Popups` (elegir épica, mover, objetivo, día del burndown, vistazo, triage, objetivos, diario, rutina).
> - Los bloques que vivían directo en el JSX del `return` (destacada, cierre, popups, panorama, lista) se envolvieron tal cual en `const renderX = () => (<>…</>)` y se dejó `{renderX()}` en su lugar; después se movieron como las funciones.
> - Las vistas se crean con hooks que devuelven funciones de pintar (`renderX`), no como componentes: así el código se mueve idéntico. Convertirlas en componentes con su propio estado es un paso posterior, ya con cada vista en su archivo.

### Paso 5 · Limpieza

> **Hecho (2026-12-03):** `EditorEpica` (editor de la épica), `ListaEpicas` (panorama, vencimientos, selector, lista y tabla) y los efectos en dos hooks que conservan su orden: `useEfectosCarga` (antes de `useFocoEpicas`) y `useEfectosPantalla` (al final, antes del `return`). El principal quedó con los estados, los derivados que se usan al pintar, la llamada a cada pieza y el `return` (698 líneas). El archivo más grande es `EpicaDestacada.tsx` (1,911): partirlo más ya sería rediseño, no mudanza.

- `EpicasDashboard.tsx` queda como «el armado»: contexto, barra de arriba, el orden de las secciones y nada más. La meta es menos de unas 800 líneas, sin ningún archivo de Épicas de más de unas 1,500.
- Anotar el mapa nuevo en `advl-home-arquitectura` (qué vive en cada archivo), para que el siguiente chat vaya directo al archivo correcto.

## Lista de prueba después de cada paso

- `/epicas` abre sin errores en la consola, con los datos reales.
- Enfoque de hoy: planear una tarea, cambiar de día en la tira, arrastrar para reordenar, terminarla y deshacer.
- Ficha: abrirla desde el enfoque, desde el backlog y desde la épica; editar estado, avance, subtarea y link (incluido uno de Obsidian); cerrar.
- Backlog: filtro, orden, editar una celda y una acción en bloque.
- Épica destacada: cambiar de épica, pestaña de Objetivos, marcar una rutina.
- `/dia` y `/roadmap`: abrir la ficha de una tarea, cambiar algo, cerrarla y ver el cambio reflejado.
- Celular (ancho de 375 px): `/epicas` y la ficha se ven bien.

## Riesgos y cómo se cuidan

| Riesgo | Cuidado |
|---|---|
| Una vista dependía de un estado de otra sin que se notara | Mover tal cual; si `tsc` marca una variable faltante, va al contexto y no se duplica |
| Se pierden escrituras o el deshacer | `patchEpic`, `snapshot`/`restore` y los toasts se mueven sin cambiar su lógica; probar terminar y deshacer en cada paso |
| La ficha en Mi día y Roadmap deja de avisar cuando ya guardó | Mantener el contrato `FichaEmbebida` exacto (la promesa en `onClose`) |
| Preferencias guardadas (`PREFS_KEY`, localStorage) o ligas `?e=&t=` | Mismas llaves y mismos parámetros; no renombrar |
| Más vueltas de pintado (más lento) | Contexto partido (datos y acciones aparte) y `useMemo` donde ya estaban |

## Cuánto es

- Paso 0 y Paso 1: una sesión.
- Paso 2: una sesión, con cuidado.
- Paso 3: una sesión.
- Paso 4: entre 4 y 6 sesiones, una vista por sesión, y se puede parar en cualquier vista.
- Paso 5: un rato.

Cada paso deja la app funcionando y publicada, así que se puede pausar entre pasos sin dejar nada a medias.

## Después (no es parte de este plan)

`src/app/tiempo/TiempoClient.tsx` (6,271 líneas) tiene el mismo problema y le serviría el mismo tratamiento, aprovechando el contexto de Épicas para lo que comparten (sesión de foco, ficha de tarea).
