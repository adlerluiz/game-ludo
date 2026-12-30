/* ==========================================================================
   LUDO — Gerenciador de Multiplayer P2P com PeerJS (window.Ludo.Multiplayer)
   Topologia Estrela (Host Autoritativo):
   - O Host cria uma sala (código curto LUDO-XXXX) e mantém o motor oficial.
   - Convidados conectam-se via PeerJS, enviam pedidos (req_roll / req_move)
     e recebem eventos sincronizados (lobby_state, game_start, dice_rolled,
     piece_moved, theme_changed).
   ========================================================================== */
(function (global) {
  "use strict";

  const Ludo = (global.Ludo = global.Ludo || {});
  const COLORS = Ludo.BoardMap.COLORS;
  const PEER_PREFIX = "ludo3d-room-";

  let peer = null;
  let hostConn = null; // usado pelo Guest
  const guestConns = new Map(); // peerId -> DataConnection (usado pelo Host)

  let mode = "offline"; // "offline" | "host" | "guest"
  let roomCode = null;
  let myColor = null;
  let lobbySlots = []; // [{ color, name, peerId, isBot, isHost, connected }]

  const callbacks = {
    onStatus: function () {},
    onLobbyUpdate: function () {},
    onMessage: function () {},
    onError: function () {},
    onDisconnect: function () {},
  };

  function setCallbacks(cbs) {
    Object.assign(callbacks, cbs || {});
  }

  function isAvailable() {
    return typeof global.Peer === "function";
  }

  function generateRoomCode() {
    const num = Math.floor(1000 + Math.random() * 9000);
    return `LUDO-${num}`;
  }

  function normalizeCode(input) {
    const raw = String(input || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, "");
    if (!raw) return "";
    if (/^\d{4}$/.test(raw)) return `LUDO-${raw}`;
    return raw;
  }

  function codeToPeerId(code) {
    return `${PEER_PREFIX}${normalizeCode(code).toLowerCase()}`;
  }

  function getShareLink() {
    if (!roomCode) return "";
    try {
      const url = new URL(global.location.href);
      url.searchParams.set("sala", roomCode);
      return url.toString();
    } catch (_) {
      return roomCode;
    }
  }

  function getRoomCodeFromUrl() {
    try {
      const params = new URLSearchParams(global.location.search);
      return normalizeCode(params.get("sala"));
    } catch (_) {
      return "";
    }
  }

  function getMode() {
    return mode;
  }

  function isHost() {
    return mode === "host";
  }

  function isGuest() {
    return mode === "guest";
  }

  function isOnline() {
    return mode === "host" || mode === "guest";
  }

  function getMyColor() {
    return myColor;
  }

  function getRoomCode() {
    return roomCode;
  }

  function getLobbySlots() {
    return lobbySlots.slice();
  }

  function getPeerColor(peerId) {
    const slot = lobbySlots.find((s) => s.peerId === peerId);
    return slot ? slot.color : null;
  }

  function broadcast(payload) {
    if (mode !== "host") return;
    guestConns.forEach((conn) => {
      if (conn && conn.open) {
        try {
          conn.send(payload);
        } catch (err) {
          console.warn("Erro ao enviar para peer:", err);
        }
      }
    });
  }

  function sendToHost(payload) {
    if (mode !== "guest" || !hostConn || !hostConn.open) return false;
    try {
      hostConn.send(payload);
      return true;
    } catch (err) {
      console.warn("Erro ao enviar para host:", err);
      return false;
    }
  }

  function emitLobbyUpdate() {
    callbacks.onLobbyUpdate({
      mode,
      roomCode,
      myColor,
      slots: getLobbySlots(),
    });
    if (mode === "host") {
      broadcast({
        type: "lobby_state",
        roomCode,
        slots: getLobbySlots(),
        themeId: Ludo.Themes ? Ludo.Themes.getCurrent().id : "default",
      });
    }
  }

  function leave() {
    guestConns.forEach((conn) => {
      try {
        conn.close();
      } catch (_) {}
    });
    guestConns.clear();

    if (hostConn) {
      try {
        hostConn.close();
      } catch (_) {}
      hostConn = null;
    }

    if (peer) {
      try {
        peer.destroy();
      } catch (_) {}
      peer = null;
    }

    mode = "offline";
    roomCode = null;
    myColor = null;
    lobbySlots = [];
  }

  function findNextFreeColor() {
    return COLORS.find((c) => !lobbySlots.some((s) => s.color === c)) || null;
  }

  /**
   * Cria uma sala como Host usando PeerJS.
   */
  function createRoom(hostName) {
    leave();
    if (!isAvailable()) {
      callbacks.onError("Biblioteca PeerJS não carregada. Verifique sua conexão com a internet.");
      return;
    }

    const cleanName = (hostName || "").trim() || "Host";
    const code = generateRoomCode();
    const peerId = codeToPeerId(code);

    mode = "host";
    roomCode = code;
    myColor = "red";
    lobbySlots = [
      {
        color: "red",
        name: cleanName,
        peerId: peerId,
        isBot: false,
        isHost: true,
        connected: true,
      },
    ];

    callbacks.onStatus("Criando sala P2P...");

    peer = new global.Peer(peerId);

    peer.on("open", () => {
      callbacks.onStatus("Sala pronta! Compartilhe o código ou o link com seus amigos.");
      emitLobbyUpdate();
    });

    peer.on("connection", (conn) => {
      conn.on("open", () => {
        guestConns.set(conn.peer, conn);
      });

      conn.on("data", (msg) => {
        if (!msg || typeof msg !== "object") return;

        if (msg.type === "join_lobby") {
          const existing = lobbySlots.find((s) => s.peerId === conn.peer);
          if (!existing) {
            const freeColor = findNextFreeColor();
            if (!freeColor) {
              conn.send({ type: "room_full" });
              setTimeout(() => {
                try {
                  conn.close();
                } catch (_) {}
              }, 150);
              return;
            }
            const gName = (msg.name || "").trim() || `Jogador ${lobbySlots.length + 1}`;
            lobbySlots.push({
              color: freeColor,
              name: gName,
              peerId: conn.peer,
              isBot: false,
              isHost: false,
              connected: true,
            });
          } else {
            existing.connected = true;
          }

          conn.send({
            type: "assigned_seat",
            color: getPeerColor(conn.peer),
            roomCode,
          });
          emitLobbyUpdate();
          callbacks.onStatus(`${lobbySlots.length}/4 jogadores na sala.`);
          return;
        }

        // Encaminha pedidos de jogo (req_roll / req_move) ao controlador app.js
        callbacks.onMessage(msg, conn.peer);
      });

      conn.on("close", () => {
        guestConns.delete(conn.peer);
        const slot = lobbySlots.find((s) => s.peerId === conn.peer);
        if (slot) {
          const leftName = slot.name;
          const leftColor = slot.color;
          // Se ainda no lobby, libera a vaga; em jogo, marca como desconectado
          callbacks.onDisconnect({ peerId: conn.peer, color: leftColor, name: leftName });
          slot.connected = false;
          emitLobbyUpdate();
        }
      });
    });

    peer.on("error", (err) => {
      if (err && err.type === "unavailable-id") {
        // Raríssimo conflito de código: tenta outro automaticamente
        createRoom(hostName);
        return;
      }
      callbacks.onError(`Erro PeerJS: ${err && err.message ? err.message : "falha de conexão"}`);
    });
  }

  /**
   * Entra em uma sala existente como Convidado (Guest).
   */
  function joinRoom(codeInput, guestName) {
    leave();
    if (!isAvailable()) {
      callbacks.onError("Biblioteca PeerJS não carregada. Verifique sua conexão com a internet.");
      return;
    }

    const code = normalizeCode(codeInput);
    if (!code) {
      callbacks.onError("Informe um código de sala válido (ex: LUDO-1234).");
      return;
    }

    const cleanName = (guestName || "").trim() || "Jogador";
    const hostPeerId = codeToPeerId(code);

    mode = "guest";
    roomCode = code;
    myColor = null;
    lobbySlots = [];

    callbacks.onStatus(`Conectando à sala ${code}...`);

    peer = new global.Peer();

    peer.on("open", () => {
      hostConn = peer.connect(hostPeerId, { reliable: true });

      hostConn.on("open", () => {
        callbacks.onStatus(`Conectado à sala ${code}! Entrando no lobby...`);
        hostConn.send({ type: "join_lobby", name: cleanName });
      });

      hostConn.on("data", (msg) => {
        if (!msg || typeof msg !== "object") return;

        if (msg.type === "assigned_seat") {
          myColor = msg.color;
          callbacks.onStatus(`Você entrou na sala! Aguardando o host iniciar a partida...`);
          return;
        }

        if (msg.type === "room_full") {
          callbacks.onError("A sala já está cheia (máximo 4 jogadores).");
          leave();
          return;
        }

        if (msg.type === "lobby_state") {
          lobbySlots = msg.slots || [];
          if (msg.themeId && Ludo.Themes) {
            Ludo.Themes.apply(msg.themeId, { persist: false });
          }
          callbacks.onLobbyUpdate({
            mode,
            roomCode,
            myColor,
            slots: getLobbySlots(),
          });
          return;
        }

        callbacks.onMessage(msg, hostPeerId);
      });

      hostConn.on("close", () => {
        if (mode === "guest") {
          callbacks.onDisconnect({ isHost: true });
          leave();
        }
      });

      hostConn.on("error", () => {
        callbacks.onError("Não foi possível conectar ao host da sala.");
      });
    });

    peer.on("error", (err) => {
      if (err && err.type === "peer-unavailable") {
        callbacks.onError(`Sala ${code} não encontrada. Verifique o código.`);
        leave();
        return;
      }
      callbacks.onError(`Erro PeerJS: ${err && err.message ? err.message : "falha de conexão"}`);
    });
  }

  /**
   * Remove um convidado que desconectou ainda no lobby.
   */
  function removeLobbySlot(color) {
    if (mode !== "host") return;
    lobbySlots = lobbySlots.filter((s) => s.color !== color);
    emitLobbyUpdate();
  }

  /**
   * Permite ao Host preencher vagas restantes com Bots ao iniciar a partida.
   */
  function buildMatchPlayers(fillWithBots) {
    const result = lobbySlots.map((s) => ({
      color: s.color,
      name: s.name,
      isBot: Boolean(s.isBot),
      peerId: s.peerId || null,
    }));

    if (fillWithBots) {
      const theme = Ludo.Themes ? Ludo.Themes.getCurrent() : null;
      COLORS.forEach((color) => {
        if (!result.some((p) => p.color === color)) {
          const label = (theme && theme.playerLabels && theme.playerLabels[color]) || color;
          result.push({
            color,
            name: `Bot ${label}`,
            isBot: true,
            peerId: null,
          });
        }
      });
    }

    // Ordena sempre no sentido horário do tabuleiro
    result.sort((a, b) => COLORS.indexOf(a.color) - COLORS.indexOf(b.color));
    return result;
  }

  Ludo.Multiplayer = {
    setCallbacks,
    isAvailable,
    normalizeCode,
    getShareLink,
    getRoomCodeFromUrl,
    getMode,
    isHost,
    isGuest,
    isOnline,
    getMyColor,
    getRoomCode,
    getLobbySlots,
    getPeerColor,
    createRoom,
    joinRoom,
    leave,
    broadcast,
    sendToHost,
    removeLobbySlot,
    buildMatchPlayers,
  };
})(window);
