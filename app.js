const STORAGE_KEY = "tableTennisTournamentBracket.v1";
const DEFAULT_TITLE = "Tournament Bracket";
const LEGACY_TITLES = new Set([
  "Table Tennis Tournament",
  "Table Tennis Tournament Bracket"
]);

const starterTeams = [
  "Team 1",
  "Team 2",
  "Team 3",
  "Team 4",
  "Team 5",
  "Team 6",
  "Team 7",
  "Team 8"
];

let state = loadState();

const elements = {
  displayTitle: document.querySelector("#displayTitle"),
  tournamentName: document.querySelector("#tournamentName"),
  lossLimit: document.querySelector("#lossLimit"),
  pairingStyle: document.querySelector("#pairingStyle"),
  teamList: document.querySelector("#teamList"),
  teamRowTemplate: document.querySelector("#teamRowTemplate"),
  addTeamBtn: document.querySelector("#addTeamBtn"),
  generateBtn: document.querySelector("#generateBtn"),
  nextRoundBtn: document.querySelector("#nextRoundBtn"),
  resetBtn: document.querySelector("#resetBtn"),
  saveBtn: document.querySelector("#saveBtn"),
  printBtn: document.querySelector("#printBtn"),
  statusPill: document.querySelector("#statusPill"),
  championBanner: document.querySelector("#championBanner"),
  standings: document.querySelector("#standings"),
  bracket: document.querySelector("#bracket")
};

function createDefaultState() {
  return {
    name: DEFAULT_TITLE,
    lossLimit: 1,
    pairingStyle: "seeded",
    teams: starterTeams.map((name, index) => createTeam(name, index + 1)),
    rounds: [],
    championId: null
  };
}

function createTeam(name, seed) {
  return {
    id: crypto.randomUUID(),
    name,
    seed,
    losses: 0,
    eliminated: false
  };
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.teams)) {
      if (!saved.name || LEGACY_TITLES.has(saved.name)) {
        saved.name = DEFAULT_TITLE;
      }
      return saved;
    }
  } catch (error) {
    console.warn("Could not load saved tournament.", error);
  }
  return createDefaultState();
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getTournamentTitle() {
  return state.name?.trim() || DEFAULT_TITLE;
}

function render() {
  const title = getTournamentTitle();
  elements.displayTitle.textContent = title;
  elements.tournamentName.value = state.name || "";
  document.title = title;
  elements.lossLimit.value = String(state.lossLimit);
  elements.pairingStyle.value = state.pairingStyle;
  renderTeams();
  renderStandings();
  renderBracket();
  updateStatus();
  saveState();
}

function renderTeams() {
  elements.teamList.innerHTML = "";
  state.teams
    .sort((a, b) => a.seed - b.seed)
    .forEach((team, index) => {
      team.seed = index + 1;
      const row = elements.teamRowTemplate.content.firstElementChild.cloneNode(true);
      const seedLabel = row.querySelector(".seed-label");
      const input = row.querySelector(".team-name-input");
      const removeBtn = row.querySelector(".remove-team-btn");

      seedLabel.textContent = index + 1;
      input.value = team.name;
      input.addEventListener("input", () => {
        team.name = input.value.trimStart();
        renderBracket();
        renderStandings();
        saveState();
      });
      removeBtn.addEventListener("click", () => {
        state.teams = state.teams.filter((item) => item.id !== team.id);
        state.rounds = [];
        state.championId = null;
        render();
      });
      elements.teamList.append(row);
    });
}

function renderStandings() {
  elements.standings.innerHTML = "";
  const teams = [...state.teams].sort((a, b) => {
    if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
    if (a.losses !== b.losses) return a.losses - b.losses;
    return a.seed - b.seed;
  });

  teams.forEach((team) => {
    const card = document.createElement("div");
    card.className = `standing-card${team.eliminated ? " eliminated" : ""}`;
    card.innerHTML = `
      <strong>${escapeHtml(team.name || `Team ${team.seed}`)}</strong>
      <span>${team.losses} ${team.losses === 1 ? "loss" : "losses"}${team.eliminated ? " - eliminated" : ""}</span>
    `;
    elements.standings.append(card);
  });
}

function renderBracket() {
  elements.bracket.innerHTML = "";
  elements.championBanner.classList.toggle("hidden", !state.championId);

  if (state.championId) {
    const champion = getTeam(state.championId);
    elements.championBanner.textContent = `${champion?.name || "Champion"} wins the tournament`;
  }

  if (state.rounds.length === 0) {
    elements.bracket.innerHTML = `<div class="empty-state">Add or edit teams, choose your elimination rule, then generate the bracket.</div>`;
    return;
  }

  state.rounds.forEach((round, roundIndex) => {
    const roundEl = document.createElement("div");
    roundEl.className = "round";
    roundEl.style.setProperty("--round-depth", roundIndex);
    roundEl.innerHTML = `<h3>Round ${roundIndex + 1}</h3>`;

    round.matches.forEach((match, matchIndex) => {
      const slotEl = document.createElement("div");
      slotEl.className = "match-slot";
      slotEl.classList.add(matchIndex % 2 === 0 ? "pair-top" : "pair-bottom");
      if (matchIndex % 2 === 1 || round.matches[matchIndex + 1]) {
        slotEl.classList.add("has-pair");
      }
      if (roundIndex > 0) slotEl.classList.add("connect-from-left");
      if (roundIndex < state.rounds.length - 1) slotEl.classList.add("connect-to-right");

      const matchEl = document.createElement("div");
      matchEl.className = `match${match.winnerId ? " match-complete" : ""}`;
      const playerA = getTeam(match.teamIds[0]);
      const playerB = getTeam(match.teamIds[1]);
      const isBye = match.teamIds.length === 1;
      matchEl.innerHTML = `
        <div class="match-title">
          <span>Match ${matchIndex + 1}</span>
          <span>${match.winnerId ? "Complete" : isBye ? "Bye" : "Waiting"}</span>
        </div>
      `;

      matchEl.append(createEntrant(match, playerA));
      if (isBye) {
        const note = document.createElement("div");
        note.className = "bye-note";
        note.textContent = "Automatically advances because there is no opponent this round.";
        matchEl.append(note);
      } else {
        matchEl.append(createEntrant(match, playerB));
      }
      slotEl.append(matchEl);
      roundEl.append(slotEl);
    });

    elements.bracket.append(roundEl);
  });
}

function createEntrant(match, team) {
  const entrant = document.createElement("div");
  entrant.className = `entrant${match.winnerId === team?.id ? " winner" : ""}`;
  const name = document.createElement("span");
  name.textContent = team?.name || "Open spot";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = match.winnerId === team?.id ? "Winner" : "Wins";
  button.disabled = Boolean(match.winnerId) || !team || match.teamIds.length === 1 || Boolean(state.championId);
  button.addEventListener("click", () => recordWinner(match.id, team.id));
  entrant.append(name, button);
  return entrant;
}

function updateStatus() {
  const activeTeams = state.teams.filter((team) => !team.eliminated);
  const currentRound = state.rounds.at(-1);
  const waitingMatches = currentRound?.matches.filter((match) => !match.winnerId && match.teamIds.length > 1).length || 0;

  if (state.championId) {
    elements.statusPill.textContent = "Complete";
  } else if (state.rounds.length === 0) {
    elements.statusPill.textContent = "Ready";
  } else if (waitingMatches > 0) {
    elements.statusPill.textContent = `${waitingMatches} match${waitingMatches === 1 ? "" : "es"} left`;
  } else {
    elements.statusPill.textContent = activeTeams.length <= 1 ? "Champion ready" : "Next round ready";
  }

  elements.nextRoundBtn.disabled = state.rounds.length === 0 || waitingMatches > 0 || Boolean(state.championId);
}

function generateBracket() {
  const namedTeams = state.teams.filter((team) => team.name.trim());
  if (namedTeams.length < 2) {
    alert("Add at least two teams before generating a bracket.");
    return;
  }

  state.teams = namedTeams.map((team, index) => ({
    ...team,
    seed: index + 1,
    losses: 0,
    eliminated: false
  }));
  state.rounds = [];
  state.championId = null;
  buildNextRound();
}

function buildNextRound() {
  const activeTeams = state.teams.filter((team) => !team.eliminated);
  if (activeTeams.length === 1) {
    state.championId = activeTeams[0].id;
    render();
    return;
  }

  const orderedTeams = orderTeams(activeTeams);
  const matches = [];
  for (let index = 0; index < orderedTeams.length; index += 2) {
    const first = orderedTeams[index];
    const second = orderedTeams[index + 1];
    const match = {
      id: crypto.randomUUID(),
      teamIds: second ? [first.id, second.id] : [first.id],
      winnerId: second ? null : first.id,
      loserId: null
    };
    matches.push(match);
  }

  state.rounds.push({ matches });
  render();
}

function orderTeams(teams) {
  const byLossThenSeed = [...teams].sort((a, b) => {
    if (a.losses !== b.losses) return a.losses - b.losses;
    return a.seed - b.seed;
  });

  if (state.pairingStyle === "random") {
    return shuffle(byLossThenSeed);
  }

  if (state.pairingStyle === "balanced") {
    const ordered = [];
    const highSeeds = [...byLossThenSeed];
    while (highSeeds.length) {
      ordered.push(highSeeds.shift());
      if (highSeeds.length) ordered.push(highSeeds.pop());
    }
    return ordered;
  }

  return byLossThenSeed;
}

function recordWinner(matchId, winnerId) {
  const match = state.rounds.flatMap((round) => round.matches).find((item) => item.id === matchId);
  if (!match || match.winnerId) return;

  const loserId = match.teamIds.find((id) => id !== winnerId);
  const loser = getTeam(loserId);
  match.winnerId = winnerId;
  match.loserId = loserId;

  if (loser) {
    loser.losses += 1;
    loser.eliminated = loser.losses >= Number(state.lossLimit);
  }

  const currentRound = state.rounds.at(-1);
  const roundComplete = currentRound.matches.every((item) => item.winnerId || item.teamIds.length === 1);
  const activeTeams = state.teams.filter((team) => !team.eliminated);
  if (roundComplete && activeTeams.length === 1) {
    state.championId = activeTeams[0].id;
  }

  render();
}

function getTeam(teamId) {
  return state.teams.find((team) => team.id === teamId);
}

function shuffle(items) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

elements.tournamentName.addEventListener("input", () => {
  state.name = elements.tournamentName.value.trimStart();
  render();
});

elements.lossLimit.addEventListener("change", () => {
  state.lossLimit = Number(elements.lossLimit.value);
  state.rounds = [];
  state.championId = null;
  state.teams.forEach((team) => {
    team.losses = 0;
    team.eliminated = false;
  });
  render();
});

elements.pairingStyle.addEventListener("change", () => {
  state.pairingStyle = elements.pairingStyle.value;
  render();
});

elements.addTeamBtn.addEventListener("click", () => {
  state.teams.push(createTeam(`Team ${state.teams.length + 1}`, state.teams.length + 1));
  state.rounds = [];
  state.championId = null;
  render();
});

elements.generateBtn.addEventListener("click", generateBracket);
elements.nextRoundBtn.addEventListener("click", buildNextRound);
elements.saveBtn.addEventListener("click", () => {
  saveState();
  elements.saveBtn.textContent = "Saved";
  setTimeout(() => {
    elements.saveBtn.textContent = "Save";
  }, 1000);
});
elements.printBtn.addEventListener("click", () => window.print());
elements.resetBtn.addEventListener("click", () => {
  if (!confirm("Reset the whole tournament bracket?")) return;
  state = createDefaultState();
  render();
});

render();
