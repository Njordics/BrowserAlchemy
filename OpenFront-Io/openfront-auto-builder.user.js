// ==UserScript==
// @name        OpenFront Auto Builder
// @namespace   https://openfront.io/
// @version     0.1.0
// @description Adds a small overlay that can automatically queue structure builds in balanced, defense, or econ modes.
// @match       https://openfront.io/*
// @match       https://*.openfront.io/*
// @grant       none
// @run-at      document-idle
// ==/UserScript==

(function () {
  "use strict";

  const UnitType = {
    City: "City",
    Factory: "Factory",
    Port: "Port",
    Warship: "Warship",
    DefensePost: "Defense Post",
    SAMLauncher: "SAM Launcher",
    MissileSilo: "Missile Silo",
  };

  const EARLY_GAME_TICKS = 6 * 60 * 10;

  const MODES = {
    balanced: {
      label: "Balanced",
      priorities: [
        UnitType.City,
        UnitType.Factory,
        UnitType.Port,
        UnitType.DefensePost,
      ],
    },
    defense: {
      label: "Defense",
      priorities: [
        UnitType.DefensePost,
        UnitType.SAMLauncher,
        UnitType.MissileSilo,
        UnitType.City,
      ],
    },
    econ: {
      label: "Econ",
      priorities: [UnitType.City, UnitType.Factory, UnitType.Port],
    },
  };

  const CSS = `
  #openfront-auto-builder {
    position: fixed;
    bottom: 12px;
    right: 12px;
    width: 220px;
    border-radius: 12px;
    background: rgba(28, 28, 28, 0.95);
    border: 1px solid rgba(255, 255, 255, 0.2);
    padding: 8px 12px;
    font-family: system-ui, "Segoe UI", sans-serif;
    color: #f9f9f9;
    z-index: 2000;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.45);
  }
  #openfront-auto-builder h4 {
    margin: 0;
    font-size: 13px;
    letter-spacing: 0.02em;
    text-transform: uppercase;
  }
  #openfront-auto-builder .status {
    font-size: 11px;
    margin-top: 4px;
    color: #b9c2cc;
    min-height: 20px;
  }
  #openfront-auto-builder .controls {
    display: flex;
    gap: 4px;
    margin-top: 8px;
  }
  #openfront-auto-builder button {
    flex: 1;
    border: none;
    border-radius: 6px;
    font-size: 12px;
    padding: 6px 4px;
    cursor: pointer;
    background: rgba(255, 255, 255, 0.08);
    color: inherit;
    transition: transform 120ms ease, background 120ms ease;
  }
  #openfront-auto-builder button.active {
    background: linear-gradient(135deg, #34d399, #10b981);
    color: #0b1119;
  }
  #openfront-auto-builder button:focus-visible {
    outline: 2px solid rgba(59, 130, 246, 0.6);
    outline-offset: 2px;
  }
  #openfront-auto-builder button:hover {
    transform: translateY(-1px);
  }
  #openfront-auto-builder .handle {
    cursor: grab;
    user-select: none;
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  #openfront-auto-builder.dragging .handle {
    cursor: grabbing;
  }
  #openfront-auto-builder .reserve-control {
    display: flex;
    justify-content: space-between;
    gap: 6px;
    margin-top: 6px;
    font-size: 11px;
    letter-spacing: 0.02em;
    text-transform: uppercase;
  }
  #openfront-auto-builder .reserve-control input {
    flex: 1;
    border: 1px solid rgba(255, 255, 255, 0.25);
    border-radius: 6px;
    padding: 4px 6px;
    background: rgba(0, 0, 0, 0.3);
    color: inherit;
  }
  `;

  class AutoBuilder {
    constructor() {
      this.buildMenu = null;
      this.game = null;
      this.statusEl = null;
      this.toggleEl = null;
      this.modeButtons = [];
      this.panel = null;
      this.interval = null;
      this.tickRunning = false;
      this.active = false;
      this.mode = "balanced";
      this.lastBuilt = null;
      this.lastBuiltTile = null;
      this.reserveGold = 0n;
      this.reserveInput = null;
      this.dragging = false;
      this.dragStart = { x: 0, y: 0 };
      this.panelStart = { x: 0, y: 0 };
      this.coverageTiles = null;
    }

    attach(buildMenu) {
      this.buildMenu = buildMenu;
      this.game = buildMenu.game ?? null;
      this.createPanel();
    }

    createPanel() {
      if (this.panel) {
        return;
      }
      const style = document.createElement("style");
      style.textContent = CSS;
      document.head.appendChild(style);

      const panel = document.createElement("div");
      panel.id = "openfront-auto-builder";
      panel.innerHTML = `
        <h4>Auto Builder</h4>
        <div class="status">Paused</div>
        <div class="controls">
          <button type="button" class="toggle">Start</button>
        </div>
      `;
      this.statusEl = panel.querySelector(".status");
      this.toggleEl = panel.querySelector(".toggle");
      this.toggleEl?.addEventListener("click", () => this.toggle());

      const modeArea = document.createElement("div");
      modeArea.className = "controls";
      Object.keys(MODES).forEach((key) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = MODES[key].label;
        btn.dataset.mode = key;
        btn.classList.toggle("active", key === this.mode);
        btn.addEventListener("click", () => this.setMode(key));
        modeArea.appendChild(btn);
        this.modeButtons.push(btn);
      });
      panel.appendChild(modeArea);
      panel.appendChild(this.createReserveControl());
      document.body.appendChild(panel);
      this.makeMovable(panel);
      this.panel = panel;
      this.updateStatus();
    }

    createReserveControl() {
      const wrapper = document.createElement("label");
      wrapper.className = "reserve-control";
      wrapper.innerHTML = `<span>Reserve</span><input type="number" min="0" step="1000" value="0" />`;
      const input = wrapper.querySelector("input");
      if (input) {
        this.reserveInput = input;
        input.addEventListener("input", () => this.setReserve(input.value));
      }
      return wrapper;
    }

    setMode(mode) {
      if (!MODES[mode]) return;
      this.mode = mode;
      this.modeButtons.forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.mode === mode);
      });
      this.updateStatus();
    }

    toggle() {
      if (this.active) {
        this.stop();
      } else {
        this.start();
      }
    }

    start() {
      if (!this.buildMenu) return;
      if (this.active) return;
      this.active = true;
      this.tick();
      this.interval = window.setInterval(() => this.tick(), 1800);
      if (this.toggleEl) {
        this.toggleEl.textContent = "Stop";
      }
      this.updateStatus();
    }

    stop() {
      this.active = false;
      if (this.interval) {
        clearInterval(this.interval);
        this.interval = null;
      }
      if (this.toggleEl) {
        this.toggleEl.textContent = "Start";
      }
      this.updateStatus();
    }

    updateStatus(message) {
      if (!this.statusEl) return;
      if (!this.active) {
        this.statusEl.textContent = "Paused";
        return;
      }
      const modeLabel = MODES[this.mode].label;
      const suffix = this.lastBuilt ? `last built ${this.lastBuilt}` : "";
      const reserveLabel =
        this.reserveGold > 0n ? ` | reserve ${this.reserveGold}` : "";
      this.statusEl.textContent = `Active (${modeLabel}) ${message ?? suffix}${reserveLabel}`;
    }

    async tick() {
      if (!this.active || this.tickRunning) {
        return;
      }
      if (!this.buildMenu || !this.buildMenu.game) {
        this.updateStatus("(waiting for game)");
        return;
      }
      this.tickRunning = true;
      this.game = this.buildMenu.game;
      this.coverageTiles = null;
      try {
        const player = this.game.myPlayer?.();
        if (!player || !player.isAlive()) {
          this.updateStatus("(no player)");
          return;
        }
        let priorities = MODES[this.mode].priorities;
        const playerGold = player.gold();
        if (playerGold <= this.reserveGold) {
          this.updateStatus("(reserve)");
          return;
        }
        const earlyPhase = this.game.ticks() < EARLY_GAME_TICKS;
        if (earlyPhase) {
          priorities = priorities.filter((unit) =>
            [UnitType.City, UnitType.Factory].includes(unit),
          );
        }
        if (this.mode === "defense") {
          const border = this.borderTiles(player);
          const samTiles = this.unitTiles(player, UnitType.SAMLauncher);
          const defenseTiles = this.unitTiles(player, UnitType.DefensePost);
          if (border.length > 0) {
            if (
              await this.tryBorderBuild(
                player,
                UnitType.SAMLauncher,
                border.filter((tile) => !samTiles.has(tile)),
                playerGold,
              )
            ) {
              return;
            }
            if (
              await this.tryBorderBuild(
                player,
                UnitType.DefensePost,
                border.filter(
                  (tile) => !samTiles.has(tile) && !defenseTiles.has(tile),
                ),
                playerGold,
              )
            ) {
              return;
            }
          }
          const coastalPorts = this.coastalWaterTiles(player);
          const portTiles = this.unitTiles(player, UnitType.Port);
          const coverage = this.samCoverageTiles(player);
          if (
            (await this.tryCoastalWarship(
              player,
              Array.from(portTiles),
              playerGold,
            )) === true
          ) {
            return;
          }
          if (
            (await this.tryCoastalPort(player, coastalPorts, playerGold)) ===
            true
          ) {
            return;
          }
          const undefendedBorders = border.filter(
            (tile) => !samTiles.has(tile) && !defenseTiles.has(tile),
          );
          if (undefendedBorders.length === 0) {
            priorities = priorities.filter(
              (unit) => unit !== UnitType.DefensePost,
            );
          }
          if (coverage.size > 0) {
            this.coverageTiles = coverage;
          }
        }
        for (const unitType of priorities) {
          const coverage =
            (unitType === UnitType.City ||
              unitType === UnitType.Factory ||
              unitType === UnitType.Port) &&
            this.coverageTiles &&
            this.coverageTiles.size > 0
              ? Array.from(this.coverageTiles)
              : null;
          const target = await this.findTarget(player, unitType, coverage);
          if (target) {
            const cost = target.unit.cost ?? 0n;
            if (playerGold - cost < this.reserveGold) {
              continue;
            }
            this.buildMenu.sendBuildOrUpgrade(target.unit, target.tile);
            this.lastBuilt = unitType;
            this.lastBuiltTile = target.tile;
            this.updateStatus();
            break;
          }
        }
      } catch (error) {
        console.error("OpenFront Auto Builder", error);
      } finally {
        this.tickRunning = false;
      }
    }

    async findTarget(player, unitType, tiles = null) {
      const candidateTiles = tiles ?? this.generateCandidates(player);
      const MAX_CHECKS = 14;
      let checks = 0;
      for (const tile of candidateTiles) {
        if (checks++ >= MAX_CHECKS) break;
        try {
          const actions = await player.actions(tile);
          const unit = actions.buildableUnits?.find(
            (u) =>
              u.type === unitType &&
              u.canBuild !== false &&
              (u.canUpgrade === false || u.canBuild !== false),
          );
          if (unit) {
            return { tile, unit };
          }
        } catch (error) {
          console.debug("player.actions failed", error);
        }
      }
      return null;
    }

    generateCandidates(player) {
      if (!this.game) return [];
      const seeds = new Set();
      const capture = (tile) => {
        if (!this.isValidTile(player, tile)) return;
        seeds.add(tile);
      };

      const unitTypes = [
        UnitType.City,
        UnitType.Factory,
        UnitType.Port,
        UnitType.DefensePost,
        UnitType.SAMLauncher,
        UnitType.MissileSilo,
      ];

      for (const type of unitTypes) {
        for (const unit of player.units(type)) {
          capture(unit.tile());
          this.walkNeighbors(unit.tile(), 2, capture);
        }
      }

      if (seeds.size === 0) {
        const width = this.game.width?.() ?? 0;
        const height = this.game.height?.() ?? 0;
        if (width && height) {
          capture(this.game.ref(Math.floor(width / 2), Math.floor(height / 2)));
        }
      }

      const arr = Array.from(seeds);
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
        return arr
        .filter((tile) => tile !== this.lastBuiltTile)
        .slice(0, 55);
    }

    borderTiles(player) {
      const gm = this.game;
      if (!gm) return [];
      const result = [];
      gm.forEachTile((tile) => {
        if (gm.ownerID(tile) !== player.smallID()) {
          return;
        }
        for (const neighbor of gm.neighbors(tile)) {
          if (gm.ownerID(neighbor) !== player.smallID()) {
            result.push(tile);
            break;
          }
        }
      });
      return result;
    }

    unitTiles(player, type) {
      return new Set(player.units(type).map((u) => u.tile()));
    }

    async tryBorderBuild(player, unitType, tiles, playerGold) {
      const MAX_CHECKS = 14;
      let checks = 0;
      for (const tile of tiles) {
        if (checks++ >= MAX_CHECKS) break;
        try {
          const actions = await player.actions(tile);
          const unit = actions.buildableUnits?.find(
            (u) => u.type === unitType && u.canBuild !== false,
          );
          if (!unit) {
            continue;
          }
          const cost = unit.cost ?? 0n;
          if (playerGold - cost < this.reserveGold) {
            continue;
          }
          this.buildMenu?.sendBuildOrUpgrade(unit, tile);
          this.lastBuilt = unitType;
          this.lastBuiltTile = tile;
          this.updateStatus();
          return true;
        } catch (error) {
          console.debug("player.actions failed", error);
        }
      }
      return false;
    }

    coastalWaterTiles(player) {
      const gm = this.game;
      if (!gm) return [];
      const set = new Set();
      gm.forEachTile((tile) => {
        if (!gm.isWater(tile)) return;
        for (const neighbor of gm.neighbors(tile)) {
          if (gm.ownerID(neighbor) === player.smallID()) {
            set.add(tile);
            break;
          }
        }
      });
      return Array.from(set);
    }

    async tryCoastalPort(player, tiles, playerGold) {
      return this.tryBorderBuild(player, UnitType.Port, tiles, playerGold);
    }

    async tryCoastalWarship(player, ports, playerGold) {
      return this.tryBorderBuild(player, UnitType.Warship, ports, playerGold);
    }

    samCoverageTiles(player) {
      if (!this.game) return new Set();
      const coverage = new Set();
      player
        .units(UnitType.SAMLauncher)
        .forEach((sam) => this.walkNeighbors(sam.tile(), 2, (tile) => coverage.add(tile)));
      return coverage;
    }

    setReserve(value) {
      this.reserveGold = this.parseReserveValue(value);
      this.updateStatus();
    }

    parseReserveValue(value) {
      const str = `${value ?? ""}`.trim();
      if (str === "") return 0n;
      const num = Number(str);
      if (Number.isNaN(num) || num < 0) {
        return 0n;
      }
      return BigInt(Math.floor(num));
    }

    walkNeighbors(start, depth, callback) {
      if (!this.game) return;
      const visited = new Set();
      const queue = [{ tile: start, depth: 0 }];
      while (queue.length > 0) {
        const { tile, depth: level } = queue.shift();
        if (visited.has(tile)) continue;
        visited.add(tile);
        callback(tile);
        if (level >= depth) continue;
        for (const neighbor of this.game.neighbors(tile)) {
          queue.push({ tile: neighbor, depth: level + 1 });
        }
      }
    }

    isValidTile(player, tile) {
      if (!this.game) return false;
      if (typeof tile !== "number" || !Number.isFinite(tile)) return false;
      if (!this.game.isValidRef(tile)) return false;
      return this.game.ownerID(tile) === player.smallID();
    }
  }

  async function waitForBuildMenu() {
    if (
      document.readyState !== "complete" &&
      document.readyState !== "interactive"
    ) {
      await new Promise((resolve) =>
        window.addEventListener("DOMContentLoaded", resolve, { once: true }),
      );
    }
    if (customElements.get("build-menu") === undefined) {
      await customElements.whenDefined("build-menu");
    }

    return new Promise((resolve) => {
      const id = window.setInterval(() => {
        const menu = document.querySelector("build-menu");
        if (menu && menu.game) {
          clearInterval(id);
          resolve(menu);
        }
      }, 400);
    });
  }

  (async () => {
    try {
      const buildMenu = await waitForBuildMenu();
      const builder = new AutoBuilder();
      builder.attach(buildMenu);
      window.addEventListener("beforeunload", () => builder.stop());
    } catch (error) {
      console.error("OpenFront Auto Builder failed to initialize", error);
    }
  })();
})();
