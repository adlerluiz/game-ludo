/* ==========================================================================
   LUDO — Controlador Principal da Interface (window.Ludo.App)
   ========================================================================== */
(function (global) {
  "use strict";

  const Ludo = (global.Ludo = global.Ludo || {});
  const COLORS = Ludo.BoardMap.COLORS;

  // Configuração inicial padrão: 1 Humano vs 3 Bots
  const defaultSetup = {
    red:    { mode: "human", name: "" },
    green:  { mode: "bot",   name: "" },
    yellow: { mode: "bot",   name: "" },
    blue:   { mode: "bot",   name: "" },
  };

  let setupDraft = JSON.parse(JSON.stringify(defaultSetup));
  let engine = null;
  let renderer = null;
  let isBusy = false;
  let botTimer = null;
  let lastConfig = null;
  let logEntries = [];

  // Contador automático de jogada (40s contínuo via requestAnimationFrame)
  const TURN_LIMIT_SECONDS = 40;
  let turnRafId = null;
  let turnDeadline = 0;
  let turnRemainingMs = TURN_LIMIT_SECONDS * 1000;
  let lastShownSeconds = -1;
  let lastTimerKey = "";
  const BASE_TITLE = document.title || "Ludo — Jogo de Tabuleiro Online";
  let lastNotifiedTurnKey = "";

  // Estado da câmera 3D
  const camera = {
    is3D: true,
    tilt: 44,
    rot: 0,
    zoom: 1,
  };

  // Referências DOM
  const els = {};

  function cacheElements() {
    els.themeLabel = document.getElementById("current-theme-label");
    els.headerThemeSelect = document.getElementById("header-theme-select");
    els.btnSound = document.getElementById("btn-sound");
    els.soundIcon = document.getElementById("sound-icon");
    els.btnRules = document.getElementById("btn-rules");
    els.btnNewGame = document.getElementById("btn-new-game");

    els.boardStage = document.querySelector(".board-stage");
    els.boardViewport = document.getElementById("board-viewport");
    els.cameraBar = document.getElementById("camera-bar");
    els.btnToggle3D = document.getElementById("btn-toggle-3d");
    els.btnRotLeft = document.getElementById("btn-rot-left");
    els.btnRotRight = document.getElementById("btn-rot-right");
    els.camTiltRange = document.getElementById("cam-tilt-range");
    els.btnCamReset = document.getElementById("btn-cam-reset");

    els.boardGrid = document.getElementById("board-grid");
    els.piecesLayer = document.getElementById("pieces-layer");

    els.turnCard = document.getElementById("turn-card");
    els.turnDot = document.getElementById("turn-dot");
    els.turnPlayerName = document.getElementById("turn-player-name");
    els.turnTimer = document.getElementById("turn-timer");
    els.turnTimerTrack = document.getElementById("turn-timer-track");
    els.turnTimerFill = document.getElementById("turn-timer-fill");
    els.turnBadge = document.getElementById("turn-badge");
    els.turnStatus = document.getElementById("turn-status");

    els.btnRollDice = document.getElementById("btn-roll-dice");
    els.btnRollLabel = document.getElementById("btn-roll-label");
    els.diceFace = document.getElementById("dice-face");
    els.diceHint = document.getElementById("dice-hint");

    els.playersList = document.getElementById("players-list");
    els.playersCountMeta = document.getElementById("players-count-meta");
    els.moveLog = document.getElementById("move-log");
    els.logCountMeta = document.getElementById("log-count-meta");
    els.btnToggleLog = document.getElementById("btn-toggle-log");
    els.toastContainer = document.getElementById("toast-container");

    els.setupModal = document.getElementById("setup-modal");
    els.heroTagline = document.getElementById("hero-tagline");
    els.heroActions = document.getElementById("hero-actions");
    els.heroEmblemCenter = document.querySelector(".he-center");
    els.btnQuickPlay = document.getElementById("btn-quick-play");
    els.btnToggleMore = document.getElementById("btn-toggle-more");
    els.moreOptionsPanel = document.getElementById("more-options-panel");
    els.onlineHostName = document.getElementById("online-host-name");
    els.onlineRoomInput = document.getElementById("online-room-input");
    els.btnCreateRoom = document.getElementById("btn-create-room");
    els.btnJoinRoom = document.getElementById("btn-join-room");
    els.onlineLobby = document.getElementById("online-lobby");
    els.lobbyRoomCode = document.getElementById("lobby-room-code");
    els.lobbyStatus = document.getElementById("lobby-status");
    els.lobbyPlayers = document.getElementById("lobby-players");
    els.btnCopyCode = document.getElementById("btn-copy-code");
    els.btnCopyLink = document.getElementById("btn-copy-link");
    els.btnLeaveRoom = document.getElementById("btn-leave-room");
    els.btnStartOnline = document.getElementById("btn-start-online");

    els.setupThemeCards = document.getElementById("setup-theme-cards");
    els.setupPlayersGrid = document.getElementById("setup-players-grid");
    els.optTripleSix = document.getElementById("opt-triple-six");
    els.optAutoMove = document.getElementById("opt-auto-move");
    els.btnCancelSetup = document.getElementById("btn-cancel-setup");
    els.btnStartGame = document.getElementById("btn-start-game");

    els.rulesModal = document.getElementById("rules-modal");

    els.victoryModal = document.getElementById("victory-modal");
    els.victorySubtitle = document.getElementById("victory-subtitle");
    els.victoryRanking = document.getElementById("victory-ranking");
    els.btnVictoryConfig = document.getElementById("btn-victory-config");
    els.btnVictoryRematch = document.getElementById("btn-victory-rematch");
  }

  function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    els.toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 2500);
  }

  function addLog(text, color) {
    logEntries.unshift({ text, color });
    if (logEntries.length > 100) logEntries.pop();
    els.moveLog.innerHTML = "";
    logEntries.forEach((entry) => {
      const li = document.createElement("li");
      if (entry.color) li.className = `color-${entry.color}`;
      li.textContent = entry.text;
      els.moveLog.appendChild(li);
    });
    if (els.btnToggleLog) {
      els.btnToggleLog.hidden = logEntries.length <= 5;
      const expanded = els.moveLog.classList.contains("is-expanded");
      els.btnToggleLog.textContent = expanded
        ? "Recolher histórico ⌃"
        : "Ver histórico completo ⌄";
    }
    if (els.logCountMeta) {
      els.logCountMeta.textContent = els.moveLog.classList.contains("is-expanded")
        ? `${logEntries.length} jogadas`
        : "5 recentes";
    }
  }

  function updateSoundButton() {
    els.soundIcon.textContent = Ludo.Sound.isMuted() ? "🔇" : "🔊";
  }

  function getHouseLabel(color) {
    const theme = Ludo.Themes.getCurrent();
    return (theme.playerLabels && theme.playerLabels[color]) || color;
  }

  function renderThemePickers() {
    const themes = Ludo.Themes.list();
    const current = Ludo.Themes.getCurrent();

    els.themeLabel.textContent = current.name;
    if (els.heroTagline) {
      const taglines = {
        default: "Clássico em 3D",
        alien: "Invasão Alienígena",
        ww2: "Comando Tático",
      };
      els.heroTagline.textContent = taglines[current.id] || current.name;
    }
    if (els.heroEmblemCenter) {
      els.heroEmblemCenter.textContent = current.centerSymbol || "★";
    }

    // Select do cabeçalho
    els.headerThemeSelect.innerHTML = "";
    themes.forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t.id;
      opt.textContent = t.name;
      if (t.id === current.id) opt.selected = true;
      els.headerThemeSelect.appendChild(opt);
    });

    // Botões de ícone no modal inicial
    els.setupThemeCards.innerHTML = "";
    themes.forEach((t) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = `theme-card theme-icon-btn${t.id === current.id ? " selected" : ""}`;
      card.title = t.name;
      card.setAttribute("aria-label", t.name);
      card.innerHTML = `<span class="theme-emoji" aria-hidden="true">${t.icon || "🎨"}</span>`;
      card.addEventListener("click", () => {
        Ludo.Themes.apply(t.id);
      });
      els.setupThemeCards.appendChild(card);
    });
  }

  function renderSetupPlayers() {
    els.setupPlayersGrid.innerHTML = "";
    COLORS.forEach((color) => {
      const entry = setupDraft[color];
      const card = document.createElement("div");
      card.className = `setup-player-card color-${color}${entry.mode === "off" ? " is-off" : ""}`;

      const top = document.createElement("div");
      top.className = "setup-player-top";

      const house = document.createElement("span");
      house.className = "setup-player-house";
      house.textContent = getHouseLabel(color);

      const select = document.createElement("select");
      select.setAttribute("aria-label", `Modo de ${getHouseLabel(color)}`);
      [
        { v: "human", l: "Humano" },
        { v: "bot", l: "Bot (IA)" },
        { v: "off", l: "Desativado" },
      ].forEach((optData) => {
        const opt = document.createElement("option");
        opt.value = optData.v;
        opt.textContent = optData.l;
        if (entry.mode === optData.v) opt.selected = true;
        select.appendChild(opt);
      });
      select.addEventListener("change", () => {
        entry.mode = select.value;
        card.classList.toggle("is-off", entry.mode === "off");
        input.disabled = entry.mode === "off";
      });

      top.appendChild(house);
      top.appendChild(select);

      const input = document.createElement("input");
      input.type = "text";
      input.maxLength = 16;
      input.placeholder = entry.mode === "bot" ? `Bot ${getHouseLabel(color)}` : getHouseLabel(color);
      input.value = entry.name;
      input.disabled = entry.mode === "off";
      input.addEventListener("input", () => {
        entry.name = input.value;
      });

      card.appendChild(top);
      card.appendChild(input);
      els.setupPlayersGrid.appendChild(card);
    });
  }

  function applyPreset(preset) {
    if (preset === "solo") {
      setupDraft.red.mode = "human";
      setupDraft.green.mode = "bot";
      setupDraft.yellow.mode = "bot";
      setupDraft.blue.mode = "bot";
    } else if (preset === "duo") {
      setupDraft.red.mode = "human";
      setupDraft.green.mode = "off";
      setupDraft.yellow.mode = "human";
      setupDraft.blue.mode = "off";
    } else if (preset === "quad") {
      COLORS.forEach((c) => (setupDraft[c].mode = "human"));
    }
    renderSetupPlayers();
  }

  function clearBotTimer() {
    if (botTimer) {
      clearTimeout(botTimer);
      botTimer = null;
    }
  }

  function stopTurnTimer() {
    if (turnRafId) {
      cancelAnimationFrame(turnRafId);
      turnRafId = null;
    }
    lastShownSeconds = -1;
    if (els.turnTimer) {
      els.turnTimer.textContent = "⏱ —";
      els.turnTimer.classList.remove("is-warning", "is-danger");
      els.turnTimer.style.opacity = "0.45";
    }
    if (els.turnTimerFill) {
      els.turnTimerFill.style.width = "0%";
      els.turnTimerFill.classList.remove("is-warning", "is-danger");
    }
  }

  function renderTurnTimerUI(remainingMs) {
    if (!els.turnTimer || !els.turnTimerTrack || !els.turnTimerFill) return;
    const totalMs = TURN_LIMIT_SECONDS * 1000;
    const clampedMs = Math.max(0, remainingMs);
    const pct = Math.max(0, Math.min(100, (clampedMs / totalMs) * 100));
    const secs = Math.ceil(clampedMs / 1000);

    els.turnTimer.style.opacity = "1";
    els.turnTimerFill.style.width = `${pct}%`;

    if (secs !== lastShownSeconds) {
      lastShownSeconds = secs;
      els.turnTimer.textContent = `⏱ ${secs}s`;
    }

    const isWarning = secs <= 15 && secs > 7;
    const isDanger = secs <= 7;
    els.turnTimer.classList.toggle("is-warning", isWarning);
    els.turnTimer.classList.toggle("is-danger", isDanger);
    els.turnTimerFill.classList.toggle("is-warning", isWarning);
    els.turnTimerFill.classList.toggle("is-danger", isDanger);
  }

  function syncTurnTimer() {
    if (!engine || isBusy) {
      if (turnRafId) {
        cancelAnimationFrame(turnRafId);
        turnRafId = null;
      }
      turnRemainingMs = Math.max(0, turnDeadline - Date.now());
      return;
    }
    const state = engine.getState();
    const current = engine.getCurrentPlayer();
    const MP = Ludo.Multiplayer;
    const isGuestOnline = Boolean(MP && MP.isGuest());

    if (!current || state.phase === "finished" || current.isBot || isGuestOnline) {
      lastTimerKey = "";
      stopTurnTimer();
      return;
    }

    const key = `${state.turnCount}:${current.color}:${state.phase}:${state.diceValue ?? ""}`;
    if (key !== lastTimerKey) {
      lastTimerKey = key;
      turnRemainingMs = TURN_LIMIT_SECONDS * 1000;
      lastShownSeconds = -1;
    }

    turnDeadline = Date.now() + turnRemainingMs;
    renderTurnTimerUI(turnRemainingMs);

    if (turnRafId) cancelAnimationFrame(turnRafId);

    function tick() {
      if (!engine || isBusy) {
        turnRafId = null;
        return;
      }
      const st = engine.getState();
      const cur = engine.getCurrentPlayer();
      if (!cur || st.phase === "finished" || cur.isBot) {
        stopTurnTimer();
        return;
      }

      const rem = turnDeadline - Date.now();
      turnRemainingMs = rem;
      renderTurnTimerUI(rem);

      if (rem <= 0) {
        stopTurnTimer();
        lastTimerKey = "";
        showToast("Tempo esgotado! Jogada automática.");
        if (st.phase === "roll") {
          handleRollDice({ fromNetwork: true });
        } else if (st.phase === "move") {
          const bestId = engine.chooseBotMove();
          if (bestId) handleMovePiece(bestId, { fromNetwork: true });
        }
        return;
      }

      turnRafId = requestAnimationFrame(tick);
    }

    turnRafId = requestAnimationFrame(tick);
  }

  function buildGameConfigFromDraft() {
    const players = [];
    COLORS.forEach((color) => {
      const entry = setupDraft[color];
      if (entry.mode === "off") return;
      const defaultName =
        entry.mode === "bot" ? `Bot ${getHouseLabel(color)}` : getHouseLabel(color);
      players.push({
        color,
        isBot: entry.mode === "bot",
        name: entry.name.trim() || defaultName,
      });
    });

    if (players.length < 2) {
      showToast("Selecione pelo menos 2 jogadores!");
      return null;
    }

    return {
      players,
      options: {
        tripleSixRule: Boolean(els.optTripleSix.checked),
        autoMoveSingle: Boolean(els.optAutoMove.checked),
      },
    };
  }

  function startGame(config) {
    clearBotTimer();
    stopTurnTimer();
    lastTimerKey = "";
    isBusy = false;
    lastConfig = JSON.parse(JSON.stringify(config));
    engine = Ludo.Engine.createEngine(config);
    logEntries = [];
    els.moveLog.classList.remove("is-expanded");
    if (els.btnToggleLog) {
      els.btnToggleLog.hidden = true;
      els.btnToggleLog.textContent = "Ver tudo";
    }
    els.moveLog.innerHTML = '<li class="log-empty">Partida iniciada! Boa sorte!</li>';
    els.setupModal.hidden = true;
    els.victoryModal.hidden = true;
    els.btnCancelSetup.hidden = false;

    updateAllUI();
    showToast("Partida iniciada!");
    scheduleBotIfNeeded();
  }

  function isMyTurn() {
    if (!engine) return false;
    const current = engine.getCurrentPlayer();
    if (!current || current.isBot) return false;
    if (Ludo.Multiplayer && Ludo.Multiplayer.isOnline()) {
      return current.color === Ludo.Multiplayer.getMyColor();
    }
    return true;
  }

  function updateTurnCard(state) {
    const current = engine.getCurrentPlayer();
    els.turnCard.className = "panel-card hud-turn-card turn-card";
    els.turnDot.className = "turn-dot";

    if (!current || state.phase === "finished") {
      els.turnPlayerName.textContent = "Fim de Jogo";
      els.turnBadge.textContent = "";
      els.turnStatus.textContent = "Temos um vencedor!";
      els.btnRollDice.disabled = true;
      els.btnRollLabel.disabled = true;
      return;
    }

    const mine = isMyTurn();
    const online = Ludo.Multiplayer && Ludo.Multiplayer.isOnline();

    els.turnCard.classList.add(`turn-${current.color}`);
    els.turnDot.classList.add(`color-${current.color}`);
    els.turnPlayerName.textContent = current.name;
    if (current.isBot) {
      els.turnBadge.textContent = "Bot";
    } else if (online && current.color === Ludo.Multiplayer.getMyColor()) {
      els.turnBadge.textContent = "Você";
    } else if (online) {
      els.turnBadge.textContent = "Online";
    } else {
      els.turnBadge.textContent = "Humano";
    }

    const canHumanRoll = !isBusy && state.phase === "roll" && mine;
    els.btnRollDice.disabled = !canHumanRoll;
    els.btnRollLabel.disabled = !canHumanRoll;
    els.diceHint.textContent = current.isBot
      ? "Aguardando jogada do Bot..."
      : online && !mine
        ? `Aguardando ${current.name}...`
        : state.phase === "move"
          ? "Clique em um peão destacado"
          : "ou pressione Espaço";

    if (state.phase === "roll") {
      els.turnStatus.textContent = current.isBot
        ? `${current.name} está preparando o dado...`
        : online && !mine
          ? `Vez de ${current.name} rolar o dado.`
          : "Role o dado para jogar.";
    } else if (state.phase === "move") {
      els.turnStatus.textContent = current.isBot
        ? `${current.name} tirou ${state.diceValue} e está escolhendo...`
        : online && !mine
          ? `${current.name} tirou ${state.diceValue} e está escolhendo...`
          : `Você tirou ${state.diceValue}! Escolha um peão destacado.`;
    }
  }

  function updatePlayersList(state) {
    els.playersList.innerHTML = "";
    const current = engine.getCurrentPlayer();
    const theme = Ludo.Themes.getCurrent();

    if (els.playersCountMeta) {
      const count = state.players.length;
      const themeId = Ludo.Themes.getCurrent().id;
      const noun =
        themeId === "alien"
          ? "Facções"
          : themeId === "ww2"
            ? "Esquadrões"
            : "Jogadores";
      els.playersCountMeta.textContent = `${count} ${noun}`;
    }

    state.players.forEach((player) => {
      const row = document.createElement("div");
      const isActive = state.phase !== "finished" && current && current.color === player.color;
      row.className = `player-row color-${player.color}${isActive ? " is-active" : ""}`;

      const finishedCount = engine.countFinished(player);
      const onBoardCount = engine.countOnBoard(player);
      const inYardCount = engine.countInYard(player);
      const icon = (theme.playerIcons && theme.playerIcons[player.color]) || "";

      row.innerHTML = `
        <span class="player-swatch color-${player.color}">${icon}</span>
        <div class="player-row-info">
          <div class="player-row-name">
            <span>${player.name}</span>
            ${player.isBot ? '<span class="mini-tag">BOT</span>' : ""}
            ${player.finishedRank ? `<span class="mini-tag">${player.finishedRank}º</span>` : ""}
          </div>
          <div class="player-row-stats">Base: ${inYardCount} · Pista: ${onBoardCount} · Casa: ${finishedCount}/4</div>
        </div>
        <div class="player-progress" aria-label="${finishedCount} de 4 peões finalizados">
          ${[0, 1, 2, 3]
            .map(
              (i) =>
                `<span class="prog-pip color-${player.color}${i < finishedCount ? " done" : ""}"></span>`
            )
            .join("")}
        </div>
      `;

      els.playersList.appendChild(row);
    });
  }

  function requestNotificationPermission() {
    if (!("Notification" in global)) return;
    if (Notification.permission === "default") {
      try {
        Notification.requestPermission().catch(() => {});
      } catch (_) {}
    }
  }

  function isWindowFocused() {
    return !document.hidden && (typeof document.hasFocus !== "function" || document.hasFocus());
  }

  function restoreTabTitle() {
    if (document.title !== BASE_TITLE) {
      document.title = BASE_TITLE;
    }
  }

  function notifyMyTurnIfUnfocused(state) {
    if (!engine || !state || state.phase !== "roll") return;
    const current = engine.getCurrentPlayer();
    if (!current || current.isBot || !isMyTurn()) return;

    const turnKey = `${state.turnCount}:${current.color}`;
    if (turnKey === lastNotifiedTurnKey) return;
    if (isWindowFocused()) return;

    lastNotifiedTurnKey = turnKey;
    document.title = `🎲 Sua vez! — ${BASE_TITLE}`;

    if ("Notification" in global && Notification.permission === "granted") {
      try {
        const n = new Notification("É a sua vez no Ludo!", {
          body: `${current.name}, role o dado para jogar (40s).`,
          tag: "ludo-turn",
          renotify: true,
        });
        n.onclick = () => {
          try {
            global.focus();
            n.close();
          } catch (_) {}
        };
      } catch (_) {}
    }
  }

  function updateAllUI() {
    if (!engine) return;
    const state = engine.getState();
    const interactive = !isBusy && state.phase === "move" && isMyTurn();

    renderer.render(state, { interactive });
    updateTurnCard(state);
    updatePlayersList(state);
    syncTurnTimer();
    notifyMyTurnIfUnfocused(state);
  }

  function animateDiceRoll(finalValue) {
    return new Promise((resolve) => {
      Ludo.Sound.roll();
      els.diceFace.classList.add("rolling");
      let ticks = 0;
      const interval = setInterval(() => {
        const tempVal = Math.floor(Math.random() * 6) + 1;
        els.diceFace.setAttribute("data-value", String(tempVal));
        ticks += 1;
        if (ticks >= 7) {
          clearInterval(interval);
          els.diceFace.setAttribute("data-value", String(finalValue));
          setTimeout(() => {
            els.diceFace.classList.remove("rolling");
            resolve();
          }, 120);
        }
      }, 55);
    });
  }

  async function handleRollDice(options) {
    if (!engine || isBusy) return;
    const state = engine.getState();
    if (state.phase !== "roll") return;

    const fromNetwork = Boolean(options && options.fromNetwork);
    const MP = Ludo.Multiplayer;

    // Convidado online pede ao host para rolar o dado
    if (MP && MP.isGuest() && !fromNetwork) {
      if (!isMyTurn()) return;
      MP.sendToHost({ type: "req_roll" });
      return;
    }

    isBusy = true;
    els.btnRollDice.disabled = true;
    els.btnRollLabel.disabled = true;

    const result = engine.rollDice();
    if (!result.ok) {
      isBusy = false;
      updateAllUI();
      return;
    }

    if (MP && MP.isHost()) {
      MP.broadcast({
        type: "dice_rolled",
        result: {
          value: result.value,
          playerColor: result.player.color,
          playerName: result.player.name,
          tripleSixSkip: result.tripleSixSkip,
          noMoves: result.noMoves,
          keptTurn: result.keptTurn,
          movablePieceIds: result.movablePieceIds,
        },
        state: JSON.parse(JSON.stringify(engine.getState())),
      });
    }

    await animateDiceRoll(result.value);

    if (result.tripleSixSkip) {
      Ludo.Sound.skip();
      showToast(`${result.player.name} tirou três 6 seguidos e perdeu a vez!`);
      addLog(`${result.player.name} tirou 3 seis seguidos e passou a vez.`, result.player.color);
      isBusy = false;
      updateAllUI();
      scheduleBotIfNeeded();
      return;
    }

    if (result.noMoves) {
      Ludo.Sound.skip();
      addLog(`${result.player.name} tirou ${result.value} (sem jogadas).`, result.player.color);
      showToast(`${result.player.name} tirou ${result.value} — sem jogadas.`);
      isBusy = false;
      updateAllUI();
      scheduleBotIfNeeded();
      return;
    }

    isBusy = false;
    updateAllUI();

    const current = engine.getCurrentPlayer();
    if (current.isBot && (!MP || !MP.isGuest())) {
      scheduleBotIfNeeded();
    } else if (
      isMyTurn() &&
      engine.getState().options.autoMoveSingle &&
      result.movablePieceIds.length === 1
    ) {
      setTimeout(() => {
        if (!isBusy && engine.getState().phase === "move" && isMyTurn()) {
          handleMovePiece(result.movablePieceIds[0]);
        }
      }, 280);
    }
  }

  async function handleMovePiece(pieceId, options) {
    if (!engine || isBusy) return;
    const state = engine.getState();
    if (state.phase !== "move") return;

    const fromNetwork = Boolean(options && options.fromNetwork);
    const MP = Ludo.Multiplayer;

    // Convidado online envia o pedido de movimento para o Host
    if (MP && MP.isGuest() && !fromNetwork) {
      if (!isMyTurn()) return;
      MP.sendToHost({ type: "req_move", pieceId });
      return;
    }

    isBusy = true;
    // Desabilita destaques imediatamente durante animação
    renderer.render(state, { interactive: false });

    const res = engine.movePiece(pieceId);
    if (!res.ok) {
      isBusy = false;
      updateAllUI();
      return;
    }

    if (MP && MP.isHost()) {
      MP.broadcast({
        type: "piece_moved",
        res: {
          playerColor: res.player.color,
          playerName: res.player.name,
          playerRank: res.player.finishedRank,
          piece: res.piece,
          dice: res.dice,
          toProgress: res.toProgress,
          stepPath: res.stepPath,
          exitedYard: res.exitedYard,
          reachedHome: res.reachedHome,
          captured: res.captured,
          extraTurn: res.extraTurn,
          extraReason: res.extraReason,
          playerJustFinished: res.playerJustFinished,
          gameFinished: res.gameFinished,
        },
        state: JSON.parse(JSON.stringify(engine.getState())),
      });
    }

    await playMovePresentation(res);

    if (res.gameFinished) {
      Ludo.Sound.victory();
      showVictoryModal();
      return;
    }

    scheduleBotIfNeeded();
  }

  async function playMovePresentation(res) {
    await renderer.animatePiecePath(res.piece, res.stepPath, () => {
      Ludo.Sound.step();
    });

    const pName = res.player ? res.player.name : res.playerName;
    const pColor = res.player ? res.player.color : res.playerColor;

    if (res.exitedYard) {
      Ludo.Sound.exitYard();
      addLog(`${pName} tirou ${res.dice} e saiu da base!`, pColor);
    } else if (res.captured && res.captured.length > 0) {
      Ludo.Sound.capture();
      renderer.triggerCaptureEffect(res.piece, res.toProgress);
      const victimNames = res.captured
        .map((c) => engine.getPlayerByColor(c.color)?.name || c.color)
        .join(", ");
      const themeId = Ludo.Themes.getCurrent().id;
      const actionVerb =
        themeId === "ww2" ? "explodiu" : themeId === "alien" ? "desintegrou" : "capturou";
      showToast(`${pName} ${actionVerb} ${victimNames}! Turno extra!`);
      addLog(`${pName} ${actionVerb} ${victimNames} (+1 turno)!`, pColor);
    } else if (res.reachedHome) {
      Ludo.Sound.finishPiece();
      showToast(`${pName} levou um peão ao centro!`);
      addLog(`${pName} chegou ao centro!`, pColor);
    } else {
      addLog(`${pName} avançou ${res.dice} ${res.dice === 1 ? "casa" : "casas"}.`, pColor);
    }

    if (res.extraTurn && res.extraReason === "six" && !res.gameFinished) {
      showToast(`${pName} tirou 6! Jogue novamente!`);
    }

    if (res.playerJustFinished && !res.gameFinished) {
      const rank = res.player ? res.player.finishedRank : res.playerRank;
      showToast(`${pName} terminou em ${rank}º lugar!`);
    }

    isBusy = false;
    updateAllUI();
  }

  function scheduleBotIfNeeded() {
    clearBotTimer();
    if (!engine) return;
    if (Ludo.Multiplayer && Ludo.Multiplayer.isGuest()) return; // Só o Host roda bots
    const state = engine.getState();
    if (state.phase === "finished") return;
    const current = engine.getCurrentPlayer();
    if (!current || !current.isBot) return;

    if (state.phase === "roll") {
      botTimer = setTimeout(() => {
        if (!isBusy && engine.getState().phase === "roll" && engine.getCurrentPlayer().isBot) {
          handleRollDice({ fromNetwork: true });
        }
      }, 650);
    } else if (state.phase === "move") {
      botTimer = setTimeout(() => {
        if (!isBusy && engine.getState().phase === "move" && engine.getCurrentPlayer().isBot) {
          const pieceId = engine.chooseBotMove();
          if (pieceId) handleMovePiece(pieceId, { fromNetwork: true });
        }
      }, 580);
    }
  }

  function showVictoryModal() {
    const state = engine.getState();
    const winner = engine.getPlayerByColor(state.winner);
    els.victorySubtitle.textContent = winner
      ? `${winner.name} venceu a partida!`
      : "Partida encerrada!";

    const medals = ["🥇", "🥈", "🥉", "4º"];
    els.victoryRanking.innerHTML = "";
    state.ranking.forEach((color, idx) => {
      const p = engine.getPlayerByColor(color);
      const li = document.createElement("li");
      li.innerHTML = `<span>${medals[idx] || `${idx + 1}º`} ${p ? p.name : color}</span><span>${
        p ? `${engine.countFinished(p)}/4` : ""
      }</span>`;
      els.victoryRanking.appendChild(li);
    });

    els.victoryModal.hidden = false;
  }

  function bindEvents() {
    els.headerThemeSelect.addEventListener("change", () => {
      Ludo.Themes.apply(els.headerThemeSelect.value);
    });

    els.btnSound.addEventListener("click", () => {
      Ludo.Sound.toggleMute();
      updateSoundButton();
    });

    els.btnRules.addEventListener("click", () => {
      els.rulesModal.hidden = false;
    });

    if (els.btnToggleLog) {
      els.btnToggleLog.addEventListener("click", () => {
        const expanded = els.moveLog.classList.toggle("is-expanded");
        els.btnToggleLog.textContent = expanded
          ? "Recolher histórico ⌃"
          : "Ver histórico completo ⌄";
        if (els.logCountMeta) {
          els.logCountMeta.textContent = expanded
            ? `${logEntries.length} jogadas`
            : "5 recentes";
        }
      });
    }

    els.btnNewGame.addEventListener("click", () => {
      renderSetupPlayers();
      els.setupModal.hidden = false;
    });

    els.btnCancelSetup.addEventListener("click", () => {
      els.setupModal.hidden = true;
    });

    els.btnStartGame.addEventListener("click", () => {
      const cfg = buildGameConfigFromDraft();
      if (cfg) startGame(cfg);
    });

    if (els.btnQuickPlay) {
      els.btnQuickPlay.addEventListener("click", () => {
        const myName = (els.onlineHostName && els.onlineHostName.value.trim()) || "";
        setupDraft.red.mode = "human";
        setupDraft.red.name = myName;
        setupDraft.green.mode = "bot";
        setupDraft.yellow.mode = "bot";
        setupDraft.blue.mode = "bot";
        const cfg = buildGameConfigFromDraft();
        if (cfg) startGame(cfg);
      });
    }

    if (els.btnToggleMore && els.moreOptionsPanel) {
      els.btnToggleMore.addEventListener("click", () => {
        const opening = els.moreOptionsPanel.hidden;
        els.moreOptionsPanel.hidden = !opening;
        els.btnToggleMore.textContent = opening
          ? "Fechar opções"
          : "Mais opções (Local / Regras)";
      });
    }

    els.btnRollDice.addEventListener("click", handleRollDice);
    els.btnRollLabel.addEventListener("click", handleRollDice);

    els.btnVictoryRematch.addEventListener("click", () => {
      if (lastConfig) startGame(lastConfig);
    });

    els.btnVictoryConfig.addEventListener("click", () => {
      els.victoryModal.hidden = true;
      renderSetupPlayers();
      els.setupModal.hidden = false;
    });

    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-close-modal");
        const modal = document.getElementById(id);
        if (modal) modal.hidden = true;
      });
    });

    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyPreset(btn.getAttribute("data-preset"));
      });
    });

    // Atalho Espaço para rolar o dado
    document.addEventListener("keydown", (ev) => {
      if (ev.code !== "Space") return;
      if (!els.setupModal.hidden || !els.rulesModal.hidden || !els.victoryModal.hidden) return;
      const tag = (ev.target && ev.target.tagName) || "";
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (!engine || isBusy) return;
      if (engine.getState().phase === "roll" && isMyTurn()) {
        ev.preventDefault();
        handleRollDice();
      }
    });

    // Atualiza labels, símbolos e seletores sempre que o tema mudar
    Ludo.Themes.onChange((theme) => {
      renderThemePickers();
      renderSetupPlayers();
      if (renderer) {
        renderer.applyThemeMetadata(engine ? engine.getState() : null);
      }
      if (engine) {
        updateAllUI();
      }
      if (Ludo.Multiplayer && Ludo.Multiplayer.isHost()) {
        Ludo.Multiplayer.broadcast({ type: "theme_changed", themeId: theme.id });
      }
    });
  }

  function applyCamera() {
    if (!els.boardStage || !els.boardViewport) return;
    els.boardViewport.classList.toggle("is-3d", camera.is3D);
    if (els.cameraBar) {
      els.cameraBar.classList.toggle("is-3d", camera.is3D);
    }
    els.btnToggle3D.classList.toggle("is-active", camera.is3D);
    els.btnToggle3D.textContent = camera.is3D ? "3D" : "2D";
    els.camTiltRange.value = String(camera.is3D ? Math.round(camera.tilt) : 0);
    els.camTiltRange.disabled = !camera.is3D;
    els.btnRotLeft.disabled = !camera.is3D;
    els.btnRotRight.disabled = !camera.is3D;

    els.boardStage.style.setProperty("--cam-tilt", `${camera.is3D ? camera.tilt : 0}deg`);
    els.boardStage.style.setProperty("--cam-rot", `${camera.is3D ? camera.rot : 0}deg`);
    els.boardStage.style.setProperty("--cam-zoom", String(camera.zoom));
  }

  function bindCameraControls() {
    if (!els.boardViewport) return;

    els.btnToggle3D.addEventListener("click", () => {
      camera.is3D = !camera.is3D;
      if (camera.is3D && camera.tilt < 10) camera.tilt = 44;
      applyCamera();
    });

    els.btnRotLeft.addEventListener("click", () => {
      camera.is3D = true;
      camera.rot -= 90;
      applyCamera();
    });

    els.btnRotRight.addEventListener("click", () => {
      camera.is3D = true;
      camera.rot += 90;
      applyCamera();
    });

    els.camTiltRange.addEventListener("input", () => {
      camera.is3D = true;
      camera.tilt = Number(els.camTiltRange.value);
      applyCamera();
    });

    els.btnCamReset.addEventListener("click", () => {
      camera.is3D = true;
      camera.tilt = 44;
      camera.rot = 0;
      camera.zoom = 1;
      applyCamera();
    });

    // Zoom suave com o scroll do mouse sobre o tabuleiro
    els.boardViewport.addEventListener(
      "wheel",
      (ev) => {
        ev.preventDefault();
        const step = ev.deltaY < 0 ? 0.08 : -0.08;
        camera.zoom = Math.max(0.65, Math.min(1.65, Number((camera.zoom + step).toFixed(2))));
        applyCamera();
      },
      { passive: false }
    );

    // Arrastar com o mouse/toque para girar a câmera 3D livremente
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startRot = 0;
    let startTilt = 0;

    els.boardViewport.addEventListener("pointerdown", (ev) => {
      if (!camera.is3D) return;
      if (ev.target && ev.target.closest(".piece-movable")) return;
      dragging = true;
      startX = ev.clientX;
      startY = ev.clientY;
      startRot = camera.rot;
      startTilt = camera.tilt;
      els.boardViewport.classList.add("is-dragging");
      try {
        els.boardViewport.setPointerCapture(ev.pointerId);
      } catch (_) {}
    });

    els.boardViewport.addEventListener("pointermove", (ev) => {
      if (!dragging) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      camera.rot = startRot - dx * 0.45;
      camera.tilt = Math.max(0, Math.min(62, startTilt - dy * 0.25));
      applyCamera();
    });

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      els.boardViewport.classList.remove("is-dragging");
    }

    els.boardViewport.addEventListener("pointerup", endDrag);
    els.boardViewport.addEventListener("pointercancel", endDrag);

    applyCamera();
  }

  function showHeroActionsView() {
    if (els.heroActions) els.heroActions.hidden = false;
    if (els.onlineLobby) els.onlineLobby.hidden = true;
  }

  function showLobbyView() {
    if (els.heroActions) els.heroActions.hidden = true;
    if (els.moreOptionsPanel) els.moreOptionsPanel.hidden = true;
    if (els.onlineLobby) els.onlineLobby.hidden = false;
  }

  function renderLobby(info) {
    if (!info || !info.roomCode) {
      showHeroActionsView();
      return;
    }
    showLobbyView();
    els.lobbyRoomCode.textContent = info.roomCode;
    els.lobbyPlayers.innerHTML = "";
    (info.slots || []).forEach((slot) => {
      const li = document.createElement("li");
      const meTag = slot.color === info.myColor ? " (Você)" : "";
      const hostTag = slot.isHost ? " · Host" : "";
      const offTag = slot.connected === false ? " (off)" : "";
      li.innerHTML = `<span class="lobby-dot color-${slot.color}"></span><span>${slot.name}${meTag}${hostTag}${offTag}</span>`;
      els.lobbyPlayers.appendChild(li);
    });

    if (els.btnStartOnline) {
      if (info.mode === "host") {
        els.btnStartOnline.disabled = false;
        els.btnStartOnline.textContent =
          info.slots.length < 2 ? "Começar com robôs" : "Começar partida";
      } else {
        els.btnStartOnline.disabled = true;
        els.btnStartOnline.textContent = "Aguardando host...";
      }
    }
  }

  function copyText(text, label) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast(`${label} copiado!`))
        .catch(() => showToast(text));
    } else {
      showToast(text);
    }
  }

  function bindMultiplayer() {
    const MP = Ludo.Multiplayer;
    if (!MP) return;

    MP.setCallbacks({
      onStatus: (msg) => {
        if (els.lobbyStatus) els.lobbyStatus.textContent = msg;
      },
      onLobbyUpdate: (info) => {
        renderLobby(info);
      },
      onError: (msg) => {
        showToast(msg);
        if (els.lobbyStatus) els.lobbyStatus.textContent = msg;
      },
      onDisconnect: (info) => {
        if (info && info.isHost) {
          showToast("O host encerrou a sala.");
          showHeroActionsView();
          els.setupModal.hidden = false;
          return;
        }
        if (info && info.name) {
          showToast(`${info.name} saiu da sala.`);
          if (!engine && MP.isHost()) {
            MP.removeLobbySlot(info.color);
          }
        }
      },
      onMessage: async (msg, senderPeerId) => {
        if (!msg || typeof msg !== "object") return;

        // Mensagens recebidas pelo Host vindas de convidados
        if (MP.isHost()) {
          const senderColor = MP.getPeerColor(senderPeerId);
          const current = engine && engine.getCurrentPlayer();
          if (!current || senderColor !== current.color) return;

          if (msg.type === "req_roll" && engine.getState().phase === "roll") {
            handleRollDice({ fromNetwork: true });
          } else if (msg.type === "req_move" && engine.getState().phase === "move") {
            handleMovePiece(msg.pieceId, { fromNetwork: true });
          }
          return;
        }

        // Mensagens recebidas pelo Convidado vindas do Host
        if (MP.isGuest()) {
          if (msg.type === "theme_changed" && msg.themeId) {
            Ludo.Themes.apply(msg.themeId, { persist: false });
            return;
          }

          if (msg.type === "game_start") {
            if (msg.themeId) Ludo.Themes.apply(msg.themeId, { persist: false });
            lastConfig = msg.config;
            engine = Ludo.Engine.createEngine(msg.config);
            engine.setState(msg.state);
            logEntries = [];
            els.moveLog.innerHTML = '<li class="log-empty">Partida online iniciada!</li>';
            els.setupModal.hidden = true;
            els.victoryModal.hidden = true;
            els.btnCancelSetup.hidden = false;
            isBusy = false;
            updateAllUI();
            showToast(`Partida online iniciada! Sua cor: ${getHouseLabel(MP.getMyColor())}`);
            return;
          }

          if (msg.type === "dice_rolled" && engine) {
            isBusy = true;
            await animateDiceRoll(msg.result.value);
            engine.setState(msg.state);

            if (msg.result.tripleSixSkip) {
              Ludo.Sound.skip();
              showToast(`${msg.result.playerName} tirou três 6 seguidos e perdeu a vez!`);
              addLog(`${msg.result.playerName} tirou 3 seis seguidos.`, msg.result.playerColor);
            } else if (msg.result.noMoves) {
              Ludo.Sound.skip();
              addLog(`${msg.result.playerName} tirou ${msg.result.value} (sem jogadas).`, msg.result.playerColor);
            }
            isBusy = false;
            updateAllUI();
            return;
          }

          if (msg.type === "piece_moved" && engine) {
            isBusy = true;
            renderer.render(engine.getState(), { interactive: false });
            await playMovePresentation(msg.res);
            engine.setState(msg.state);
            updateAllUI();
            if (msg.res.gameFinished) {
              Ludo.Sound.victory();
              showVictoryModal();
            }
          }
        }
      },
    });

    els.btnCreateRoom.addEventListener("click", () => {
      MP.createRoom(els.onlineHostName.value);
      showLobbyView();
      els.lobbyRoomCode.textContent = MP.getRoomCode() || "...";
    });

    els.btnJoinRoom.addEventListener("click", () => {
      MP.joinRoom(els.onlineRoomInput.value, els.onlineHostName.value);
      showLobbyView();
      els.lobbyRoomCode.textContent = MP.normalizeCode(els.onlineRoomInput.value) || "...";
    });

    if (els.btnStartOnline) {
      els.btnStartOnline.addEventListener("click", () => {
        if (!MP.isHost()) return;
        const slots = MP.getLobbySlots();
        const players = MP.buildMatchPlayers(slots.length < 2);
        const cfg = {
          players,
          options: {
            tripleSixRule: Boolean(els.optTripleSix.checked),
            autoMoveSingle: Boolean(els.optAutoMove.checked),
          },
        };
        startGame(cfg);
        MP.broadcast({
          type: "game_start",
          config: cfg,
          state: JSON.parse(JSON.stringify(engine.getState())),
          themeId: Ludo.Themes.getCurrent().id,
        });
      });
    }

    els.btnCopyCode.addEventListener("click", () => copyText(MP.getRoomCode(), "Código"));
    els.btnCopyLink.addEventListener("click", () => copyText(MP.getShareLink(), "Link"));
    els.btnLeaveRoom.addEventListener("click", () => {
      MP.leave();
      showHeroActionsView();
      showToast("Você saiu da sala online.");
    });

    // Se abrir um link com ?sala=LUDO-XXXX, pré-preenche e destaca o código
    const urlCode = MP.getRoomCodeFromUrl();
    if (urlCode && els.onlineRoomInput) {
      els.onlineRoomInput.value = urlCode;
      els.onlineRoomInput.focus();
    }
  }

  function init() {
    cacheElements();
    Ludo.Themes.restore();
    updateSoundButton();

    renderer = Ludo.Renderer.createRenderer({
      gridEl: els.boardGrid,
      piecesLayerEl: els.piecesLayer,
      onPieceClick: (pieceId) => {
        if (!isMyTurn()) return;
        handleMovePiece(pieceId);
      },
    });

    renderThemePickers();
    renderSetupPlayers();
    bindEvents();
    bindMultiplayer();
    bindCameraControls();

    // Pede permissão de notificação ao acessar (e reforça no 1º clique se o navegador exigir gesto)
    requestNotificationPermission();
    document.addEventListener("pointerdown", requestNotificationPermission, { once: true });
    global.addEventListener("focus", restoreTabTitle);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) restoreTabTitle();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  Ludo.App = {
    startGame,
    getEngine: () => engine,
  };
})(window);
