/* ==========================================================================
   LUDO — ThemeRegistry & ThemeManager (window.Ludo.Themes)
   Sistema plugável de temas baseado em CSS Custom Properties + metadados.
   ========================================================================== */
(function (global) {
  "use strict";

  const Ludo = (global.Ludo = global.Ludo || {});
  const STORAGE_KEY = "ludo.selectedTheme";

  const registry = new Map();
  const listeners = new Set();
  let currentId = "default";

  /**
   * Garante que a folha de estilo do tema esteja carregada no <head>.
   */
  function ensureStylesheet(theme) {
    if (!theme.stylesheet) return;
    const linkId = `theme-css-${theme.id}`;
    if (document.getElementById(linkId)) return;

    const existing = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).find(
      (link) => link.getAttribute("href") === theme.stylesheet
    );
    if (existing) return;

    const link = document.createElement("link");
    link.id = linkId;
    link.rel = "stylesheet";
    link.href = theme.stylesheet;
    const baseLink = document.querySelector('link[href="css/base.css"]');
    if (baseLink && baseLink.parentNode) {
      baseLink.parentNode.insertBefore(link, baseLink);
    } else {
      document.head.appendChild(link);
    }
  }

  /**
   * Registra um novo tema.
   * Campos esperados:
   * - id: string único (corresponde a [data-theme="<id>"])
   * - name: nome exibido na interface
   * - description: descrição curta
   * - stylesheet: caminho opcional do CSS (ex: "css/themes/neon.css")
   * - swatches: array de 4 cores hex para pré-visualização
   * - playerLabels: { red, green, yellow, blue }
   * - playerIcons: { red, green, yellow, blue } (texto/emoji opcional no peão)
   * - safeSymbol: símbolo das casas seguras (ex: "★")
   * - centerSymbol: símbolo do centro do tabuleiro (ex: "★", "👑")
   */
  function register(definition) {
    if (!definition || !definition.id) {
      throw new Error("Tema inválido: campo 'id' é obrigatório.");
    }
    const normalized = Object.assign(
      {
        name: definition.id,
        description: "",
        stylesheet: null,
        swatches: ["#dc2626", "#16a34a", "#eab308", "#2563eb"],
        playerLabels: {
          red: "Vermelho",
          green: "Verde",
          yellow: "Amarelo",
          blue: "Azul",
        },
        playerIcons: {
          red: "",
          green: "",
          yellow: "",
          blue: "",
        },
        safeSymbol: "★",
        centerSymbol: "★",
      },
      definition
    );
    registry.set(normalized.id, normalized);
    return normalized;
  }

  function list() {
    return Array.from(registry.values());
  }

  function get(id) {
    return registry.get(id) || registry.get("default") || list()[0] || null;
  }

  function getCurrent() {
    return get(currentId);
  }

  function apply(id, options) {
    const theme = get(id);
    if (!theme) return null;

    const persist = !options || options.persist !== false;
    currentId = theme.id;
    ensureStylesheet(theme);
    document.documentElement.setAttribute("data-theme", theme.id);

    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEY, theme.id);
      } catch (_) {
        // Ignora indisponibilidade de localStorage
      }
    }

    listeners.forEach((cb) => {
      try {
        cb(theme);
      } catch (err) {
        console.error("Erro em listener de tema:", err);
      }
    });

    return theme;
  }

  function restore() {
    let saved = "default";
    try {
      saved = localStorage.getItem(STORAGE_KEY) || "default";
    } catch (_) {
      saved = "default";
    }
    return apply(registry.has(saved) ? saved : "default", { persist: false });
  }

  function onChange(callback) {
    if (typeof callback === "function") {
      listeners.add(callback);
    }
    return () => listeners.delete(callback);
  }

  /* ------------------------------------------------------------------------
     Tema Padrão: Clássico
     Novos temas podem ser registrados abaixo ou em arquivos separados
     chamando Ludo.Themes.register({ ... }).
     ------------------------------------------------------------------------ */
  register({
    id: "default",
    name: "Clássico",
    icon: "🎲",
    description: "Moldura amadeirada e cores tradicionais",
    stylesheet: "css/themes/default.css",
    swatches: ["#dc2626", "#16a34a", "#eab308", "#2563eb"],
    playerLabels: {
      red: "Vermelho",
      green: "Verde",
      yellow: "Amarelo",
      blue: "Azul",
    },
    playerIcons: {
      red: "",
      green: "",
      yellow: "",
      blue: "",
    },
    safeSymbol: "★",
    centerSymbol: "★",
  });

  register({
    id: "alien",
    name: "Alienígena",
    icon: "👽",
    description: "Estação espacial neon e facções bio-luminescentes",
    stylesheet: "css/themes/alien.css",
    swatches: ["#f43f5e", "#22c55e", "#facc15", "#06b6d4"],
    playerLabels: {
      red: "Xenomorfo",
      green: "Reptiliano",
      yellow: "Solaris",
      blue: "Nebulosa",
    },
    playerIcons: {
      red: "👾",
      green: "👽",
      yellow: "🛸",
      blue: "✦",
    },
    safeSymbol: "◈",
    centerSymbol: "🛸",
  });

  register({
    id: "ww2",
    name: "Guerra Mundial",
    icon: "🪖",
    description: "Sala de comando tática, mapa vintage e esquadrões",
    stylesheet: "css/themes/ww2.css",
    swatches: ["#b91c1c", "#4d7c0f", "#b45309", "#1e3a8a"],
    playerLabels: {
      red: "Artilharia",
      green: "Infantaria",
      yellow: "Deserto",
      blue: "Marinha",
    },
    playerIcons: {
      red: "✚",
      green: "✪",
      yellow: "▲",
      blue: "⚓",
    },
    safeSymbol: "⛨",
    centerSymbol: "✪",
  });

  Ludo.Themes = {
    register,
    list,
    get,
    getCurrent,
    apply,
    restore,
    onChange,
  };
})(window);
