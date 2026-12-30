/* ==========================================================================
   LUDO — Mapa Geométrico do Tabuleiro 15x15 (window.Ludo.BoardMap)
   ========================================================================== */
(function (global) {
  "use strict";

  const Ludo = (global.Ludo = global.Ludo || {});

  const COLORS = ["red", "green", "yellow", "blue"];

  // 52 casas da trilha principal em sentido horário: [row, col] (0-indexed)
  const MAIN_TRACK = [
    // 0..4: Saída Vermelha (indo para direita)
    [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
    // 5..10: Subindo à esquerda do topo
    [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
    // 11..12: Topo
    [0, 7], [0, 8],
    // 13..17: Saída Verde (descendo)
    [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
    // 18..23: Indo para direita
    [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
    // 24..25: Direita
    [7, 14], [8, 14],
    // 26..30: Saída Amarela (indo para esquerda)
    [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
    // 31..36: Descendo à direita da base
    [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
    // 37..38: Base
    [14, 7], [14, 6],
    // 39..43: Saída Azul (subindo)
    [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
    // 44..49: Indo para esquerda
    [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
    // 50..51: Esquerda (50 é a curva de entrada para a reta vermelha)
    [7, 0], [6, 0],
  ];

  // Índice inicial na MAIN_TRACK para cada cor
  const START_INDEX = {
    red: 0,
    green: 13,
    yellow: 26,
    blue: 39,
  };

  // Casas seguras (4 saídas + 4 estrelas simétricas a 8 passos de cada saída)
  const START_INDICES = new Set([0, 13, 26, 39]);
  const STAR_INDICES = new Set([8, 21, 34, 47]);
  const SAFE_INDICES = new Set([...START_INDICES, ...STAR_INDICES]);

  // Setas indicativas nas casas de entrada das retas finais (opcional)
  const HOME_ENTRY_ARROW = {
    red: { row: 7, col: 0, arrow: "▸" },
    green: { row: 0, col: 7, arrow: "▾" },
    yellow: { row: 7, col: 14, arrow: "◂" },
    blue: { row: 14, col: 7, arrow: "▴" },
  };

  // 5 casas da reta final de cada cor (progress 51..55)
  const HOME_STRETCH = {
    red:    [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
    green:  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
    yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
    blue:   [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  };

  // Posições percentuais (0..100) dentro da base 6x6 para os 4 slots de cada cor
  // Cada base ocupa 40% (6/15). Centro da base: offsets exatos dos 4 círculos.
  function yardSlotsFor(originRow, originCol) {
    // padding 13% da base (6 células) + padding interno 12% + gap 14%
    // Calculado de forma centralizada simétrica para encaixar perfeitamente nos slots visuais.
    const rCenter = originRow + 3;
    const cCenter = originCol + 3;
    const spread = 1.07;
    return [
      { x: ((cCenter - spread) / 15) * 100, y: ((rCenter - spread) / 15) * 100 },
      { x: ((cCenter + spread) / 15) * 100, y: ((rCenter - spread) / 15) * 100 },
      { x: ((cCenter - spread) / 15) * 100, y: ((rCenter + spread) / 15) * 100 },
      { x: ((cCenter + spread) / 15) * 100, y: ((rCenter + spread) / 15) * 100 },
    ];
  }

  const YARD_SLOTS = {
    red: yardSlotsFor(0, 0),
    green: yardSlotsFor(0, 9),
    yellow: yardSlotsFor(9, 9),
    blue: yardSlotsFor(9, 0),
  };

  // Posições percentuais para peões que finalizaram (progress = 56) dentro do triângulo de cada cor
  const FINISH_SLOTS = {
    red: [
      { x: (6.35 / 15) * 100, y: (7.05 / 15) * 100 },
      { x: (6.35 / 15) * 100, y: (7.95 / 15) * 100 },
      { x: (6.75 / 15) * 100, y: (7.28 / 15) * 100 },
      { x: (6.75 / 15) * 100, y: (7.72 / 15) * 100 },
    ],
    green: [
      { x: (7.05 / 15) * 100, y: (6.35 / 15) * 100 },
      { x: (7.95 / 15) * 100, y: (6.35 / 15) * 100 },
      { x: (7.28 / 15) * 100, y: (6.75 / 15) * 100 },
      { x: (7.72 / 15) * 100, y: (6.75 / 15) * 100 },
    ],
    yellow: [
      { x: (8.65 / 15) * 100, y: (7.05 / 15) * 100 },
      { x: (8.65 / 15) * 100, y: (7.95 / 15) * 100 },
      { x: (8.25 / 15) * 100, y: (7.28 / 15) * 100 },
      { x: (8.25 / 15) * 100, y: (7.72 / 15) * 100 },
    ],
    blue: [
      { x: (7.05 / 15) * 100, y: (8.65 / 15) * 100 },
      { x: (7.95 / 15) * 100, y: (8.65 / 15) * 100 },
      { x: (7.28 / 15) * 100, y: (8.25 / 15) * 100 },
      { x: (7.72 / 15) * 100, y: (8.25 / 15) * 100 },
    ],
  };

  function cellCenterPercent(row, col) {
    return {
      x: ((col + 0.5) / 15) * 100,
      y: ((row + 0.5) / 15) * 100,
    };
  }

  function toGlobalTrackIndex(color, progress) {
    if (progress < 0 || progress > 50) return null;
    return (START_INDEX[color] + progress) % 52;
  }

  function isSafeTrackIndex(trackIndex) {
    return SAFE_INDICES.has(trackIndex);
  }

  function getPieceCoords(color, pieceIndex, progress) {
    if (progress < 0) {
      return YARD_SLOTS[color][pieceIndex];
    }
    if (progress <= 50) {
      const idx = toGlobalTrackIndex(color, progress);
      const [row, col] = MAIN_TRACK[idx];
      return cellCenterPercent(row, col);
    }
    if (progress <= 55) {
      const [row, col] = HOME_STRETCH[color][progress - 51];
      return cellCenterPercent(row, col);
    }
    return FINISH_SLOTS[color][pieceIndex];
  }

  function getPositionKey(color, pieceIndex, progress) {
    if (progress < 0) return `yard:${color}:${pieceIndex}`;
    if (progress <= 50) return `track:${toGlobalTrackIndex(color, progress)}`;
    if (progress <= 55) return `home:${color}:${progress - 51}`;
    return `finish:${color}:${pieceIndex}`;
  }

  // Ângulo inicial padrão por cor (em graus: 0 = direita, 90 = baixo, 180 = esquerda, -90 = cima)
  const DEFAULT_FACING = {
    red: 0,
    green: 90,
    yellow: 180,
    blue: -90,
  };

  /**
   * Calcula a direção (em graus) que a peça deve apontar ao andar pelo tabuleiro.
   * 0° = direita (+X), 90° = baixo (+Y), 180° = esquerda (-X), -90° = cima (-Y).
   */
  function getFacingAngle(color, pieceIndex, progress) {
    if (progress < 0) {
      return DEFAULT_FACING[color] ?? 0;
    }
    if (progress >= 56) {
      return DEFAULT_FACING[color] ?? 0;
    }
    const cur = getPieceCoords(color, pieceIndex, progress);
    const next = getPieceCoords(color, pieceIndex, Math.min(56, progress + 1));
    const dx = next.x - cur.x;
    const dy = next.y - cur.y;
    if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
      return DEFAULT_FACING[color] ?? 0;
    }
    return Math.round(Math.atan2(dy, dx) * (180 / Math.PI));
  }

  Ludo.BoardMap = {
    COLORS,
    MAIN_TRACK,
    START_INDEX,
    START_INDICES,
    STAR_INDICES,
    SAFE_INDICES,
    HOME_ENTRY_ARROW,
    HOME_STRETCH,
    YARD_SLOTS,
    FINISH_SLOTS,
    cellCenterPercent,
    toGlobalTrackIndex,
    isSafeTrackIndex,
    getPieceCoords,
    getPositionKey,
    getFacingAngle,
  };
})(window);
