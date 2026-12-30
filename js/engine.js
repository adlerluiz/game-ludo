/* ==========================================================================
   LUDO — Motor de Regras & Máquina de Estados (window.Ludo.Engine)
   Estado serializável e desacoplado da UI (pronto para multiplayer online).
   ========================================================================== */
(function (global) {
  "use strict";

  const Ludo = (global.Ludo = global.Ludo || {});
  const FINISH_PROGRESS = 56;
  const PIECES_PER_PLAYER = 4;

  function createEngine(config) {
    const Map = Ludo.BoardMap;
    const options = Object.assign(
      {
        tripleSixRule: true,
        autoMoveSingle: true,
      },
      (config && config.options) || {}
    );

    const players = (config.players || []).map((p, idx) => ({
      id: p.color,
      color: p.color,
      name: (p.name || "").trim() || p.color,
      isBot: Boolean(p.isBot),
      seatOrder: idx,
      finishedRank: null,
      pieces: Array.from({ length: PIECES_PER_PLAYER }, (_, pieceIdx) => ({
        id: `${p.color}-${pieceIdx}`,
        index: pieceIdx,
        color: p.color,
        progress: -1, // -1 = base, 0..50 = trilha principal, 51..55 = reta final, 56 = chegada
      })),
    }));

    const state = {
      players,
      options,
      currentPlayerIndex: 0,
      phase: "roll", // "roll" | "move" | "finished"
      diceValue: null,
      consecutiveSixes: 0,
      movablePieceIds: [],
      ranking: [],
      turnCount: 1,
      winner: null,
    };

    function getCurrentPlayer() {
      return state.players[state.currentPlayerIndex] || null;
    }

    function getPlayerByColor(color) {
      return state.players.find((p) => p.color === color) || null;
    }

    function isPlayerFinished(player) {
      return player.pieces.every((pc) => pc.progress === FINISH_PROGRESS);
    }

    function countFinished(player) {
      return player.pieces.filter((pc) => pc.progress === FINISH_PROGRESS).length;
    }

    function countOnBoard(player) {
      return player.pieces.filter((pc) => pc.progress >= 0 && pc.progress < FINISH_PROGRESS).length;
    }

    function countInYard(player) {
      return player.pieces.filter((pc) => pc.progress < 0).length;
    }

    function computeMovablePieceIds(player, dice) {
      if (!player || !dice) return [];
      return player.pieces
        .filter((pc) => {
          if (pc.progress === FINISH_PROGRESS) return false;
          if (pc.progress < 0) return dice === 6;
          return pc.progress + dice <= FINISH_PROGRESS;
        })
        .map((pc) => pc.id);
    }

    function advanceToNextPlayer() {
      const total = state.players.length;
      if (total === 0) return;

      let nextIdx = state.currentPlayerIndex;
      for (let i = 0; i < total; i++) {
        nextIdx = (nextIdx + 1) % total;
        if (!isPlayerFinished(state.players[nextIdx])) {
          state.currentPlayerIndex = nextIdx;
          break;
        }
      }
      state.diceValue = null;
      state.movablePieceIds = [];
      state.consecutiveSixes = 0;
      state.phase = "roll";
      state.turnCount += 1;
    }

    function rollDice(forcedValue) {
      if (state.phase !== "roll") {
        return { ok: false, reason: "not_roll_phase" };
      }
      const player = getCurrentPlayer();
      const value =
        typeof forcedValue === "number" && forcedValue >= 1 && forcedValue <= 6
          ? forcedValue
          : Math.floor(Math.random() * 6) + 1;

      state.diceValue = value;

      if (value === 6) {
        state.consecutiveSixes += 1;
      } else {
        state.consecutiveSixes = 0;
      }

      // Regra opcional dos 3 seis seguidos
      if (state.options.tripleSixRule && state.consecutiveSixes >= 3) {
        const skippedPlayer = player;
        advanceToNextPlayer();
        return {
          ok: true,
          value,
          player: skippedPlayer,
          tripleSixSkip: true,
          noMoves: false,
          movablePieceIds: [],
          nextPlayer: getCurrentPlayer(),
        };
      }

      const movable = computeMovablePieceIds(player, value);
      state.movablePieceIds = movable;

      if (movable.length === 0) {
        const passedPlayer = player;
        const keptTurn = value === 6;
        if (keptTurn) {
          state.phase = "roll";
          state.diceValue = null;
        } else {
          advanceToNextPlayer();
        }
        return {
          ok: true,
          value,
          player: passedPlayer,
          tripleSixSkip: false,
          noMoves: true,
          keptTurn,
          movablePieceIds: [],
          nextPlayer: getCurrentPlayer(),
        };
      }

      state.phase = "move";
      return {
        ok: true,
        value,
        player,
        tripleSixSkip: false,
        noMoves: false,
        movablePieceIds: movable.slice(),
      };
    }

    function findCapturableOpponents(player, targetProgress) {
      if (targetProgress < 0 || targetProgress > 50) return [];
      const targetGlobal = Map.toGlobalTrackIndex(player.color, targetProgress);
      if (Map.isSafeTrackIndex(targetGlobal)) return [];

      const captured = [];
      state.players.forEach((other) => {
        if (other.color === player.color) return;
        other.pieces.forEach((pc) => {
          if (pc.progress >= 0 && pc.progress <= 50) {
            if (Map.toGlobalTrackIndex(other.color, pc.progress) === targetGlobal) {
              captured.push(pc);
            }
          }
        });
      });
      return captured;
    }

    function movePiece(pieceId) {
      if (state.phase !== "move") {
        return { ok: false, reason: "not_move_phase" };
      }
      if (!state.movablePieceIds.includes(pieceId)) {
        return { ok: false, reason: "piece_not_movable" };
      }

      const player = getCurrentPlayer();
      const piece = player.pieces.find((pc) => pc.id === pieceId);
      const dice = state.diceValue;
      const fromProgress = piece.progress;
      const toProgress = fromProgress < 0 ? 0 : fromProgress + dice;

      // Caminho passo a passo para animação
      const stepPath = [];
      if (fromProgress < 0) {
        stepPath.push(0);
      } else {
        for (let p = fromProgress + 1; p <= toProgress; p++) {
          stepPath.push(p);
        }
      }

      piece.progress = toProgress;

      const exitedYard = fromProgress < 0 && toProgress === 0;
      const reachedHome = toProgress === FINISH_PROGRESS;
      const captured = [];

      const targets = findCapturableOpponents(player, toProgress);
      targets.forEach((opp) => {
        const oppPrev = opp.progress;
        opp.progress = -1;
        captured.push({
          id: opp.id,
          color: opp.color,
          index: opp.index,
          fromProgress: oppPrev,
        });
      });

      let playerJustFinished = false;
      let gameFinished = false;

      if (isPlayerFinished(player) && player.finishedRank === null) {
        playerJustFinished = true;
        state.ranking.push(player.color);
        player.finishedRank = state.ranking.length;

        const unfinished = state.players.filter((p) => !isPlayerFinished(p));
        if (unfinished.length <= 1) {
          unfinished.forEach((rem) => {
            if (rem.finishedRank === null) {
              state.ranking.push(rem.color);
              rem.finishedRank = state.ranking.length;
            }
          });
          state.phase = "finished";
          state.winner = state.ranking[0];
          state.movablePieceIds = [];
          gameFinished = true;
        }
      }

      let extraTurn = false;
      let extraReason = null;

      if (!gameFinished) {
        if (playerJustFinished) {
          advanceToNextPlayer();
        } else if (captured.length > 0) {
          extraTurn = true;
          extraReason = "capture";
          state.phase = "roll";
          state.movablePieceIds = [];
        } else if (reachedHome) {
          extraTurn = true;
          extraReason = "home";
          state.phase = "roll";
          state.movablePieceIds = [];
        } else if (dice === 6) {
          extraTurn = true;
          extraReason = "six";
          state.phase = "roll";
          state.movablePieceIds = [];
        } else {
          advanceToNextPlayer();
        }
      }

      return {
        ok: true,
        player,
        piece: Object.assign({}, piece),
        dice,
        fromProgress,
        toProgress,
        stepPath,
        exitedYard,
        reachedHome,
        captured,
        extraTurn,
        extraReason,
        playerJustFinished,
        gameFinished,
        nextPlayer: getCurrentPlayer(),
      };
    }

    /**
     * Heurística simples e divertida para escolha de jogada do Bot.
     */
    function chooseBotMove() {
      if (state.phase !== "move" || state.movablePieceIds.length === 0) return null;
      const player = getCurrentPlayer();
      const dice = state.diceValue;
      let bestId = state.movablePieceIds[0];
      let bestScore = -Infinity;

      state.movablePieceIds.forEach((id) => {
        const piece = player.pieces.find((pc) => pc.id === id);
        const from = piece.progress;
        const to = from < 0 ? 0 : from + dice;
        let score = 0;

        // Prioridade máxima: chegar ao centro
        if (to === FINISH_PROGRESS) score += 120;

        // Capturar adversário
        const caps = findCapturableOpponents(player, to);
        if (caps.length > 0) score += 95 + caps.length * 10;

        // Sair da base
        if (from < 0 && to === 0) score += 68;

        // Entrar na reta final protegida
        if (from <= 50 && to >= 51) score += 55;

        // Chegar em casa segura
        if (to >= 0 && to <= 50) {
          const gIdx = Map.toGlobalTrackIndex(player.color, to);
          if (Map.isSafeTrackIndex(gIdx)) score += 32;
        }

        // Preferir avançar peões mais adiantados
        score += Math.max(0, to) * 0.45;

        // Pequeno fator para não deixar peão vulnerável caso já esteja seguro
        if (from >= 0 && from <= 50) {
          const curIdx = Map.toGlobalTrackIndex(player.color, from);
          if (Map.isSafeTrackIndex(curIdx) && caps.length === 0 && to < 51) {
            score -= 6;
          }
        }

        // Leve aleatoriedade para partidas mais naturais
        score += Math.random() * 4;

        if (score > bestScore) {
          bestScore = score;
          bestId = id;
        }
      });

      return bestId;
    }

    function getState() {
      return state;
    }

    function setState(snapshot) {
      if (!snapshot || !Array.isArray(snapshot.players)) return;
      state.players = JSON.parse(JSON.stringify(snapshot.players));
      state.options = Object.assign({}, state.options, snapshot.options || {});
      state.currentPlayerIndex = snapshot.currentPlayerIndex ?? 0;
      state.phase = snapshot.phase || "roll";
      state.diceValue = snapshot.diceValue ?? null;
      state.consecutiveSixes = snapshot.consecutiveSixes ?? 0;
      state.movablePieceIds = Array.isArray(snapshot.movablePieceIds)
        ? snapshot.movablePieceIds.slice()
        : [];
      state.ranking = Array.isArray(snapshot.ranking) ? snapshot.ranking.slice() : [];
      state.turnCount = snapshot.turnCount ?? 1;
      state.winner = snapshot.winner ?? null;
    }

    return {
      FINISH_PROGRESS,
      PIECES_PER_PLAYER,
      getState,
      setState,
      getCurrentPlayer,
      getPlayerByColor,
      countFinished,
      countOnBoard,
      countInYard,
      isPlayerFinished,
      rollDice,
      movePiece,
      chooseBotMove,
    };
  }

  Ludo.Engine = {
    createEngine,
    FINISH_PROGRESS,
    PIECES_PER_PLAYER,
  };
})(window);
