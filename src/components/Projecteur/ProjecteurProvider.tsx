import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';

/**
 * Mode vidéoprojecteur : texte agrandi, menus masqués, plein écran.
 *
 * L'état est gardé dans sessionStorage : il suit l'enseignant d'un chapitre à l'autre
 * pendant le cours, mais ne revient pas à la visite suivante.
 * La mise en page est dans src/css/custom.css (« Mode vidéoprojecteur »).
 * Pour masquer un élément pendant la projection : attribut `data-projecteur="masquer"`.
 */
export const PROJECTEUR_STORAGE_KEY = 'uranus-projecteur';

/** Agrandissements proposés (multiplient la taille de texte choisie dans les réglages). */
export const PROJECTEUR_SCALES = [1.2, 1.4, 1.6, 1.8, 2, 2.3] as const;
const DEFAULT_SCALE = 1.4;

type State = {active: boolean; scale: number};

type ContextValue = State & {
  enter: () => void;
  exit: () => void;
  toggle: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  canZoomIn: boolean;
  canZoomOut: boolean;
  fullscreen: boolean;
  toggleFullscreen: () => void;
};

const ProjecteurContext = createContext<ContextValue | null>(null);

function readStored(): State {
  try {
    const raw = window.sessionStorage.getItem(PROJECTEUR_STORAGE_KEY);
    if (raw) return {active: false, scale: DEFAULT_SCALE, ...JSON.parse(raw)};
  } catch {
    // Stockage indisponible : on repart des valeurs par défaut.
  }
  return {active: false, scale: DEFAULT_SCALE};
}

function requestFullscreen() {
  const root = document.documentElement;
  if (!document.fullscreenElement && root.requestFullscreen) {
    root.requestFullscreen().catch(() => {
      // Refusé (iframe, navigateur…) : le mode fonctionne aussi sans plein écran.
    });
  }
}

function exitFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
}

export function ProjecteurProvider({children}: {children?: ReactNode}) {
  const [state, setState] = useState<State>({active: false, scale: DEFAULT_SCALE});
  const [loaded, setLoaded] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  // Moment de la dernière sortie du plein écran (voir la gestion d'Échap plus bas).
  const leftFullscreenAt = useRef(0);

  useEffect(() => {
    setState(readStored());
    setLoaded(true);
  }, []);

  // Applique l'état à la page et le mémorise.
  useEffect(() => {
    if (!loaded) return;
    const root = document.documentElement;
    if (state.active) {
      root.setAttribute('data-projecteur', '');
      root.style.setProperty('--uranus-projecteur-scale', String(state.scale));
    } else {
      root.removeAttribute('data-projecteur');
      root.style.removeProperty('--uranus-projecteur-scale');
    }
    try {
      window.sessionStorage.setItem(PROJECTEUR_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Navigation privée stricte : l'état vaut pour cette page.
    }
  }, [state, loaded]);

  useEffect(() => {
    const onChange = () => {
      const isFullscreen = Boolean(document.fullscreenElement);
      if (!isFullscreen) leftFullscreenAt.current = Date.now();
      setFullscreen(isFullscreen);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const enter = useCallback(() => {
    setState((s) => ({...s, active: true}));
    requestFullscreen();
  }, []);
  const exit = useCallback(() => {
    setState((s) => ({...s, active: false}));
    exitFullscreen();
  }, []);
  const toggle = useCallback(() => (state.active ? exit() : enter()), [state.active, enter, exit]);

  const index = PROJECTEUR_SCALES.findIndex((s) => s >= state.scale);
  const current = index === -1 ? PROJECTEUR_SCALES.length - 1 : index;
  const zoomIn = useCallback(
    () => setState((s) => ({...s, scale: PROJECTEUR_SCALES[Math.min(current + 1, PROJECTEUR_SCALES.length - 1)]})),
    [current],
  );
  const zoomOut = useCallback(
    () => setState((s) => ({...s, scale: PROJECTEUR_SCALES[Math.max(current - 1, 0)]})),
    [current],
  );
  const toggleFullscreen = useCallback(() => (document.fullscreenElement ? exitFullscreen() : requestFullscreen()), []);

  // Échap quitte le mode. En plein écran, le navigateur garde le premier Échap pour sortir du plein écran.
  useEffect(() => {
    if (!state.active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.fullscreenElement) return;
      // Certains navigateurs transmettent aussi à la page l'Échap qui vient de couper le plein écran.
      if (Date.now() - leftFullscreenAt.current < 500) return;
      // Une fenêtre ouverte (réglages, image agrandie…) se ferme d'abord.
      if (document.querySelector('dialog[open], .medium-zoom-overlay')) return;
      exit();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.active, exit]);

  const value = useMemo<ContextValue>(
    () => ({
      ...state,
      enter,
      exit,
      toggle,
      zoomIn,
      zoomOut,
      canZoomIn: current < PROJECTEUR_SCALES.length - 1,
      canZoomOut: current > 0,
      fullscreen,
      toggleFullscreen,
    }),
    [state, enter, exit, toggle, zoomIn, zoomOut, current, fullscreen, toggleFullscreen],
  );

  return <ProjecteurContext.Provider value={value}>{children}</ProjecteurContext.Provider>;
}

export function useProjecteur(): ContextValue {
  const context = useContext(ProjecteurContext);
  if (!context) throw new Error('useProjecteur doit être utilisé dans <ProjecteurProvider>.');
  return context;
}
