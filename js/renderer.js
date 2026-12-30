/* ==========================================================================
   LUDO — Renderizador do Tabuleiro 15x15 e Peões (window.Ludo.Renderer)
   Totalmente reativo ao ThemeManager (Ludo.Themes).
   ========================================================================== */
(function (global) {
  "use strict";

  const Ludo = (global.Ludo = global.Ludo || {});

  function createRenderer(options) {
    const gridEl = options.gridEl;
    const piecesLayerEl = options.piecesLayerEl;
    const onPieceClick = options.onPieceClick || function () {};
    const MapData = Ludo.BoardMap;

    const yardEls = {};
    const yardLabelEls = {};
    const pieceEls = new Map();
    const safeSymbolEls = [];
    let centerBadgeEl = null;
    let destDots = [];

    function isInsideYard(r, c) {
      return (
        (r < 6 && c < 6) ||
        (r < 6 && c > 8) ||
        (r > 8 && c > 8) ||
        (r > 8 && c < 6)
      );
    }

    function isInsideCenter(r, c) {
      return r >= 6 && r <= 8 && c >= 6 && c <= 8;
    }

    function buildGrid() {
      gridEl.innerHTML = "";
      safeSymbolEls.length = 0;

      const theme = Ludo.Themes.getCurrent();

      // Lookup rápido de células
      const trackLookup = new Map();
      MapData.MAIN_TRACK.forEach(([r, c], idx) => {
        trackLookup.set(`${r},${c}`, idx);
      });

      const homeLookup = new Map();
      MapData.COLORS.forEach((color) => {
        MapData.HOME_STRETCH[color].forEach(([r, c]) => {
          homeLookup.set(`${r},${c}`, color);
        });
      });

      const arrowLookup = new Map();
      MapData.COLORS.forEach((color) => {
        const info = MapData.HOME_ENTRY_ARROW[color];
        arrowLookup.set(`${info.row},${info.col}`, info.arrow);
      });

      // 4 Bases (Yards)
      MapData.COLORS.forEach((color) => {
        const yard = document.createElement("div");
        yard.className = `yard yard-${color}`;

        const label = document.createElement("span");
        label.className = "yard-label";
        label.textContent = theme.playerLabels[color] || color;
        yard.appendChild(label);

        const inner = document.createElement("div");
        inner.className = "yard-inner";
        for (let i = 0; i < 4; i++) {
          const slot = document.createElement("div");
          slot.className = "yard-slot";
          inner.appendChild(slot);
        }
        yard.appendChild(inner);

        yardEls[color] = yard;
        yardLabelEls[color] = label;
        gridEl.appendChild(yard);
      });

      // Centro de chegada (3x3) com SVG de 4 triângulos
      const center = document.createElement("div");
      center.className = "center-home";
      center.innerHTML = `
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon class="center-tri-red" points="0,0 50,50 0,100"></polygon>
          <polygon class="center-tri-green" points="0,0 100,0 50,50"></polygon>
          <polygon class="center-tri-yellow" points="100,0 100,100 50,50"></polygon>
          <polygon class="center-tri-blue" points="0,100 50,50 100,100"></polygon>
        </svg>
      `;
      centerBadgeEl = document.createElement("div");
      centerBadgeEl.className = "center-badge";
      centerBadgeEl.textContent = theme.centerSymbol || "★";
      center.appendChild(centerBadgeEl);
      gridEl.appendChild(center);

      // Curvas suaves de 1/4 de círculo nos 4 cantos internos da trilha
      const curvesSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      curvesSvg.setAttribute("class", "board-curves-svg");
      curvesSvg.setAttribute("viewBox", "0 0 150 150");
      curvesSvg.setAttribute("preserveAspectRatio", "none");
      curvesSvg.setAttribute("aria-hidden", "true");
      curvesSvg.innerHTML = `
        <!-- Canto superior esquerdo (Vermelho -> Verde) -->
        <path class="curve-fill" d="M 60 70 A 10 10 0 0 0 70 60 L 60 60 Z"></path>
        <path class="curve-stroke" d="M 60 70 A 10 10 0 0 0 70 60"></path>
        <line class="curve-stroke" x1="67.07" y1="67.07" x2="60" y2="60"></line>

        <!-- Canto superior direito (Verde -> Amarelo) -->
        <path class="curve-fill" d="M 80 60 A 10 10 0 0 0 90 70 L 90 60 Z"></path>
        <path class="curve-stroke" d="M 80 60 A 10 10 0 0 0 90 70"></path>
        <line class="curve-stroke" x1="82.93" y1="67.07" x2="90" y2="60"></line>

        <!-- Canto inferior direito (Amarelo -> Azul) -->
        <path class="curve-fill" d="M 90 80 A 10 10 0 0 0 80 90 L 90 90 Z"></path>
        <path class="curve-stroke" d="M 90 80 A 10 10 0 0 0 80 90"></path>
        <line class="curve-stroke" x1="82.93" y1="82.93" x2="90" y2="90"></line>

        <!-- Canto inferior esquerdo (Azul -> Vermelho) -->
        <path class="curve-fill" d="M 70 90 A 10 10 0 0 0 60 80 L 60 90 Z"></path>
        <path class="curve-stroke" d="M 70 90 A 10 10 0 0 0 60 80"></path>
        <line class="curve-stroke" x1="67.07" y1="82.93" x2="60" y2="90"></line>
      `;
      gridEl.appendChild(curvesSvg);

      // Células de trilha e retas finais
      for (let r = 0; r < 15; r++) {
        for (let c = 0; c < 15; c++) {
          if (isInsideYard(r, c) || isInsideCenter(r, c)) continue;

          const cell = document.createElement("div");
          cell.className = "cell";
          cell.style.gridRow = String(r + 1);
          cell.style.gridColumn = String(c + 1);

          const key = `${r},${c}`;
          const trackIdx = trackLookup.get(key);
          const homeColor = homeLookup.get(key);

          if (homeColor) {
            cell.classList.add(`home-${homeColor}`);
          } else if (trackIdx !== undefined) {
            cell.dataset.trackIndex = String(trackIdx);

            // Verifica se é saída de alguma cor
            const startColor = MapData.COLORS.find((col) => MapData.START_INDEX[col] === trackIdx);
            if (startColor) {
              cell.classList.add(`start-${startColor}`, "safe-cell");
              const sym = document.createElement("span");
              sym.className = "cell-symbol";
              sym.textContent = theme.safeSymbol || "★";
              cell.appendChild(sym);
              safeSymbolEls.push(sym);
            } else if (MapData.STAR_INDICES.has(trackIdx)) {
              cell.classList.add("safe-cell");
              const sym = document.createElement("span");
              sym.className = "cell-symbol";
              sym.textContent = theme.safeSymbol || "★";
              cell.appendChild(sym);
              safeSymbolEls.push(sym);
            }

            if (arrowLookup.has(key)) {
              const arr = document.createElement("span");
              arr.className = "start-arrow";
              arr.textContent = arrowLookup.get(key);
              cell.appendChild(arr);
            }
          }

          gridEl.appendChild(cell);
        }
      }
    }

    function applyThemeMetadata(state) {
      const theme = Ludo.Themes.getCurrent();
      safeSymbolEls.forEach((el) => {
        el.textContent = theme.safeSymbol || "★";
      });
      if (centerBadgeEl) {
        centerBadgeEl.textContent = theme.centerSymbol || "★";
      }

      MapData.COLORS.forEach((color) => {
        const labelEl = yardLabelEls[color];
        if (!labelEl) return;
        const player = state && state.players.find((p) => p.color === color);
        labelEl.textContent = player ? player.name : theme.playerLabels[color] || color;
      });

      // Atualiza ícones nos peões já existentes
      pieceEls.forEach((btn) => {
        const color = btn.dataset.color;
        const iconSpan = btn.querySelector(".piece-icon");
        if (iconSpan) {
          iconSpan.textContent = (theme.playerIcons && theme.playerIcons[color]) || "";
        }
      });
    }

    function getStackOffset(index, total) {
      if (total <= 1) return { dx: 0, dy: 0, scale: 1 };
      if (total === 2) {
        const offs = [
          { dx: -1.2, dy: -0.9, scale: 0.78 },
          { dx: 1.2, dy: 0.9, scale: 0.78 },
        ];
        return offs[index];
      }
      if (total === 3) {
        const offs = [
          { dx: -1.35, dy: -1.0, scale: 0.7 },
          { dx: 1.35, dy: -1.0, scale: 0.7 },
          { dx: 0, dy: 1.25, scale: 0.7 },
        ];
        return offs[index];
      }
      const angle = (index / total) * Math.PI * 2 + Math.PI / 4;
      const radius = 1.65;
      return {
        dx: Math.cos(angle) * radius,
        dy: Math.sin(angle) * radius,
        scale: 0.64,
      };
    }

    function ensurePieces(state) {
      const activeIds = new Set();
      const theme = Ludo.Themes.getCurrent();

      state.players.forEach((player) => {
        player.pieces.forEach((piece) => {
          activeIds.add(piece.id);
          if (!pieceEls.has(piece.id)) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `piece piece-${piece.color}`;
            btn.dataset.pieceId = piece.id;
            btn.dataset.color = piece.color;
            btn.setAttribute("aria-label", `Peão ${piece.index + 1} de ${player.name}`);

            const shadow = document.createElement("span");
            shadow.className = "piece-shadow";
            shadow.setAttribute("aria-hidden", "true");

            const ring = document.createElement("span");
            ring.className = "piece-ring";
            ring.setAttribute("aria-hidden", "true");

            const stand = document.createElement("span");
            stand.className = "piece-stand";

            // Peão 3D volumétrico real (anéis empilhados em Z + abas verticais cruzadas + cabeça esférica)
            const pawn = document.createElement("span");
            pawn.className = "piece-pawn3d";

            // 6 anéis horizontais formando base, tronco e colarinho
            for (let layer = 1; layer <= 6; layer++) {
              const disc = document.createElement("span");
              disc.className = `pawn-ring ring-${layer}`;
              disc.setAttribute("aria-hidden", "true");
              pawn.appendChild(disc);
            }

            // 2 planos verticais cruzados (90°) para silhueta sólida em qualquer ângulo
            const finA = document.createElement("span");
            finA.className = "pawn-fin fin-a";
            finA.setAttribute("aria-hidden", "true");

            const finB = document.createElement("span");
            finB.className = "pawn-fin fin-b";
            finB.setAttribute("aria-hidden", "true");

            pawn.appendChild(finA);
            pawn.appendChild(finB);

            // Cabeça esférica 3D (2 discos verticais cruzados + topo brilhante)
            const headSphere = document.createElement("span");
            headSphere.className = "pawn-sphere";
            headSphere.setAttribute("aria-hidden", "true");
            for (let h = 1; h <= 3; h++) {
              const hDisc = document.createElement("span");
              hDisc.className = `sphere-slice slice-${h}`;
              headSphere.appendChild(hDisc);
            }
            const hFinA = document.createElement("span");
            hFinA.className = "sphere-fin sfin-a";
            const hFinB = document.createElement("span");
            hFinB.className = "sphere-fin sfin-b";
            headSphere.appendChild(hFinA);
            headSphere.appendChild(hFinB);
            pawn.appendChild(headSphere);

            // Ícone/símbolo do tema no topo (ou centro em modo 2D)
            const iconSpan = document.createElement("span");
            iconSpan.className = "piece-icon";
            iconSpan.textContent = (theme.playerIcons && theme.playerIcons[piece.color]) || "";
            pawn.appendChild(iconSpan);

            stand.appendChild(pawn);

            btn.appendChild(shadow);
            btn.appendChild(ring);
            btn.appendChild(stand);

            btn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              onPieceClick(piece.id);
            });

            btn.addEventListener("pointerenter", () => {
              destDots.forEach((dot) => {
                if (dot.dataset.pieceId === piece.id) dot.classList.add("is-highlighted");
              });
            });

            btn.addEventListener("pointerleave", () => {
              destDots.forEach((dot) => {
                if (dot.dataset.pieceId === piece.id) dot.classList.remove("is-highlighted");
              });
            });

            piecesLayerEl.appendChild(btn);
            pieceEls.set(piece.id, btn);
          }
        });
      });

      // Remove peões de partidas anteriores
      pieceEls.forEach((el, id) => {
        if (!activeIds.has(id)) {
          el.remove();
          pieceEls.delete(id);
        }
      });
    }

    function render(state, renderOpts) {
      if (!state) return;
      const interactive = !renderOpts || renderOpts.interactive !== false;
      ensurePieces(state);
      applyThemeMetadata(state);

      const activeColors = new Set(state.players.map((p) => p.color));
      const currentPlayer = state.players[state.currentPlayerIndex];

      MapData.COLORS.forEach((color) => {
        const yard = yardEls[color];
        if (!yard) return;
        yard.classList.toggle("yard-inactive", !activeColors.has(color));
        yard.classList.toggle(
          "yard-active",
          state.phase !== "finished" && Boolean(currentPlayer && currentPlayer.color === color)
        );
      });

      // Agrupa peças na mesma casa para aplicar offset de empilhamento
      const groups = new Map();
      state.players.forEach((player) => {
        player.pieces.forEach((piece) => {
          const key = MapData.getPositionKey(piece.color, piece.index, piece.progress);
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(piece);
        });
      });

      const movableSet = new Set(interactive ? state.movablePieceIds : []);

      // Atualiza pontos indicadores de destino no tabuleiro
      destDots.forEach((dot) => dot.remove());
      destDots = [];

      if (interactive && state.phase === "move" && state.diceValue && movableSet.size > 0) {
        const current = state.players[state.currentPlayerIndex];
        if (current) {
          current.pieces.forEach((piece) => {
            if (!movableSet.has(piece.id)) return;
            const targetProgress = piece.progress < 0 ? 0 : piece.progress + state.diceValue;
            const targetCoords = MapData.getPieceCoords(piece.color, piece.index, targetProgress);

            const dot = document.createElement("span");
            dot.className = `dest-dot color-${piece.color}`;
            dot.dataset.pieceId = piece.id;
            dot.setAttribute("aria-hidden", "true");
            dot.style.left = `${targetCoords.x}%`;
            dot.style.top = `${targetCoords.y}%`;
            piecesLayerEl.appendChild(dot);
            destDots.push(dot);
          });
        }
      }

      groups.forEach((list) => {
        list.forEach((piece, idx) => {
          const el = pieceEls.get(piece.id);
          if (!el) return;

          const base = MapData.getPieceCoords(piece.color, piece.index, piece.progress);
          const angle = MapData.getFacingAngle(piece.color, piece.index, piece.progress);
          const off = getStackOffset(idx, list.length);
          const isMovable = movableSet.has(piece.id);
          const isFinished = piece.progress === Ludo.Engine.FINISH_PROGRESS;

          el.style.left = `${base.x + off.dx}%`;
          el.style.top = `${base.y + off.dy}%`;
          el.style.setProperty("--piece-scale", String(isFinished ? 0.72 : off.scale));
          el.style.setProperty("--piece-angle", `${angle}deg`);

          el.classList.toggle("piece-movable", isMovable);
          el.classList.toggle("piece-finished", isFinished);
          el.disabled = !isMovable;
        });
      });
    }

    function animatePiecePath(piece, stepPath, onStep) {
      return new Promise((resolve) => {
        const el = pieceEls.get(piece.id);
        if (!el || !stepPath || stepPath.length === 0) {
          resolve();
          return;
        }

        let i = 0;
        const stepDelay = stepPath.length > 1 ? 155 : 220;

        function next() {
          if (i >= stepPath.length) {
            el.classList.remove("piece-hopping");
            resolve();
            return;
          }
          const prog = stepPath[i];
          const coords = MapData.getPieceCoords(piece.color, piece.index, prog);
          const angle = MapData.getFacingAngle(piece.color, piece.index, prog);
          el.style.left = `${coords.x}%`;
          el.style.top = `${coords.y}%`;
          el.style.setProperty("--piece-scale", "1.08");
          el.style.setProperty("--piece-angle", `${angle}deg`);
          el.classList.add("piece-hopping");
          if (typeof onStep === "function") onStep(prog, i);
          i += 1;
          setTimeout(next, stepDelay);
        }

        next();
      });
    }

    function triggerCaptureEffect(attackerPiece, toProgress) {
      const theme = Ludo.Themes.getCurrent();
      const themeId = (theme && theme.id) || "default";
      const coords = MapData.getPieceCoords(attackerPiece.color, attackerPiece.index, toProgress);
      const angle = MapData.getFacingAngle(attackerPiece.color, attackerPiece.index, toProgress);

      // Efeito de recuo no tanque atacante (ou pulso rápido nas demais peças)
      const attackerEl = pieceEls.get(attackerPiece.id);
      if (attackerEl) {
        attackerEl.classList.remove("piece-firing");
        void attackerEl.offsetWidth;
        attackerEl.classList.add("piece-firing");
        setTimeout(() => attackerEl.classList.remove("piece-firing"), 420);
      }

      const fx = document.createElement("div");
      fx.className = `capture-fx fx-${themeId}`;
      fx.style.left = `${coords.x}%`;
      fx.style.top = `${coords.y}%`;
      fx.style.setProperty("--fx-angle", `${angle}deg`);
      fx.innerHTML = `
        <span class="fx-flash"></span>
        <span class="fx-ring"></span>
        <span class="fx-beam"></span>
      `;
      piecesLayerEl.appendChild(fx);
      setTimeout(() => fx.remove(), 820);
    }

    buildGrid();

    return {
      buildGrid,
      render,
      applyThemeMetadata,
      animatePiecePath,
      triggerCaptureEffect,
    };
  }

  Ludo.Renderer = {
    createRenderer,
  };
})(window);
