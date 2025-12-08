/**
 * Turnierplaner App Logic
 */

// Global State
// Global State
let state = createDefaultState();
const STORAGE_KEY = 'turnierplaner_data';

// --- Persistence Manager ---
const tournamentManager = {
    data: {
        activeId: null,
        tournaments: {} // id -> { id, name, lastEdited, data }
    },

    init() {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
            this.data = JSON.parse(stored);
        } else {
            // First time: Create default tournament
            this.createTournament("Mein Erstes Turnier", true);
        }

        // Load Active
        if (this.data.activeId && this.data.tournaments[this.data.activeId]) {
            state = this.data.tournaments[this.data.activeId].data;
        } else {
            // Fallback
            this.createTournament("Neues Turnier", true);
        }
    },

    save() {
        // Update current state into the data store
        if (this.data.activeId) {
            const t = this.data.tournaments[this.data.activeId];
            t.data = state;
            t.lastEdited = Date.now();
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
        }
    },

    createTournament(name, setActive = false) {
        const id = 't_' + Date.now();
        const newTournament = {
            id,
            name,
            lastEdited: Date.now(),
            data: createDefaultState(name)
        };
        this.data.tournaments[id] = newTournament;
        if (setActive) {
            this.data.activeId = id;
            state = newTournament.data;
            this.save();
        }
        return id;
    },

    switchTournament(id) {
        if (this.data.tournaments[id]) {
            // Save current before switching
            this.save();

            this.data.activeId = id;
            state = this.data.tournaments[id].data;
            this.save();
            location.reload(); // Simple reload to re-render everything clean
        }
    },

    deleteTournament(id) {
        if (Object.keys(this.data.tournaments).length <= 1) {
            alert("Mindestens ein Turnier muss existieren.");
            return;
        }
        if (confirm("Turnier wirklich löschen?")) {
            delete this.data.tournaments[id];
            if (this.data.activeId === id) {
                // Switch to another
                const nextId = Object.keys(this.data.tournaments)[0];
                this.data.activeId = nextId;
                state = this.data.tournaments[nextId].data;
            }
            this.save();
            renderManagerModal(); // Refresh UI if open
            if (this.data.activeId !== id) location.reload();
        }
    },

    importData(jsonData) {
        try {
            const parsed = JSON.parse(jsonData);
            // Validation simple
            if (!parsed.settings || !parsed.groups) throw new Error("Ungültiges Format");

            const name = "Importiert " + new Date().toLocaleTimeString();
            const id = this.createTournament(name);
            this.data.tournaments[id].data = parsed;
            this.switchTournament(id);
        } catch (e) {
            alert("Fehler beim Import: " + e.message);
        }
    }
};

function createDefaultState(name = "Unbenannt") {
    return {
        settings: {
            fields: 2,
            fieldNames: ["Feld 1", "Feld 2"],
            startTime: "10:00",
            matchDuration: 10,
            breakDuration: 3,
            points: { win: 3, draw: 1, loss: 0 },
            enableFairplay: false,
            rankingCriteria: ["points", "diff", "goals"],
            classes: ["a", "b", "c", "d"],
            // General Tournament Rules (free text)
            generalRules: "",
            // Fairplay Strike System
            fairplayViolations: [
                { name: "Diskussion mit Schiedsrichter", strikes: 1 },
                { name: "Meckern / Unsportliches Verhalten", strikes: 1 },
                { name: "Beleidigung", strikes: 2 },
                { name: "Rote Karte", strikes: 3 }
            ],
            fairplayPointScale: [
                { maxStrikes: 0, points: 3 },
                { maxStrikes: 2, points: 2 },
                { maxStrikes: 4, points: 1 },
                { maxStrikes: 999, points: 0 }
            ]
        },
        groups: [
            { name: "Gruppe A", teams: ["a1", "b1", "c1", "d1"] },
            { name: "Gruppe B", teams: ["a2", "b2", "c2", "d2"] },
            { name: "Gruppe C", teams: ["a3", "b3", "c3", "d3"] },
            { name: "Gruppe D", teams: ["a4", "b4", "c4", "d4"] }
        ],
        teamClasses: {
            "a1": "a", "b1": "b", "c1": "c", "d1": "d",
            "a2": "a", "b2": "b", "c2": "c", "d2": "d",
            "a3": "a", "b3": "b", "c3": "c", "d3": "d",
            "a4": "a", "b4": "b", "c4": "c", "d4": "d"
        },
        matches: [],
        standings: {}
    };
}

// --- DOM Elements & Init ---
const elements = {
    menuSection: document.querySelector('#menu .card-body'), // Fix selector to match renderSettings usage
    scheduleSection: document.getElementById('schedule'),
    standingsSection: document.getElementById('standings'),
    tabs: document.querySelectorAll('.nav-btn'),
    tabContents: document.querySelectorAll('.tab-content'),
    navToggle: document.getElementById('nav-toggle'),
    navBackdrop: document.getElementById('nav-backdrop')
};

const MOBILE_BREAKPOINT = 960;

document.addEventListener('DOMContentLoaded', () => {
    initTabs();
    initButtons();
    initMobileNav();

    // Init Persistence
    tournamentManager.init();

    // Display Current Tournament Name
    displayCurrentTournamentName();

    renderSettings();
    renderSchedule(); // Ensure schedule is also rendered if exists
    updateStandings(); // Initial calc
});

function displayCurrentTournamentName() {
    const el = document.getElementById('current-tournament-name');
    if (el && tournamentManager.data.activeId) {
        const t = tournamentManager.data.tournaments[tournamentManager.data.activeId];
        if (t) {
            el.innerHTML = `<span class="tournament-label">Aktuelles Turnier:</span> <span class="tournament-name">${t.name}</span>`;
        }
    }
}

function initTabs() {
    elements.tabs.forEach(btn => {
        btn.addEventListener('click', () => {
            // Remove active class from all
            elements.tabs.forEach(b => b.classList.remove('active'));
            elements.tabContents.forEach(c => c.classList.remove('active'));

            // Activate clicked
            btn.classList.add('active');
            const tabId = btn.dataset.tab;
            document.getElementById(tabId).classList.add('active');

            // Close mobile menu after selection
            closeMobileNav();
        });
    });
}

function initButtons() {
    const btnSave = document.getElementById('btn-save');
    if (btnSave) btnSave.addEventListener('click', generateSchedule);

    const btnReset = document.getElementById('btn-reset');
    if (btnReset) btnReset.addEventListener('click', resetTournament);
}

function closeMobileNav() {
    document.body.classList.remove('nav-open');
    if (elements.navToggle) {
        elements.navToggle.setAttribute('aria-expanded', 'false');
    }
}

function toggleMobileNav() {
    if (!elements.navToggle) return;
    const isOpen = !document.body.classList.contains('nav-open');
    document.body.classList.toggle('nav-open', isOpen);
    elements.navToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
}

function initMobileNav() {
    if (elements.navToggle) {
        elements.navToggle.addEventListener('click', toggleMobileNav);
    }
    if (elements.navBackdrop) {
        elements.navBackdrop.addEventListener('click', closeMobileNav);
    }
    window.addEventListener('resize', () => {
        if (window.innerWidth > MOBILE_BREAKPOINT) {
            closeMobileNav();
        }
    });
}

/**
 * Renders the Settings Form
 */
function renderSettings() {
    const { settings, groups, teamClasses } = state;

    let html = `
        <div class="form-grid">
            <!-- General Settings -->
            <div class="form-section">
                <h3>Allgemeine Einstellungen</h3>
                <div class="form-group">
                    <label>Startzeit</label>
                    <input type="time" value="${settings.startTime}" onchange="updateSetting('startTime', this.value)">
                </div>
                <div class="form-group">
                    <label>Spielzeit (Min)</label>
                    <input type="number" value="${settings.matchDuration}" onchange="updateSetting('matchDuration', parseInt(this.value))">
                </div>
                 <div class="form-group">
                    <label>Pause (Min)</label>
                    <input type="number" value="${settings.breakDuration}" onchange="updateSetting('breakDuration', parseInt(this.value))">
                </div>
                <div class="form-group">
                    <label>Anzahl Spielfelder</label>
                    <input type="number" min="1" max="10" value="${settings.fields}" onchange="updateFields(parseInt(this.value))">
                </div>
                 <div class="field-names-container">
                    ${settings.fieldNames.map((name, i) => `
                <div class="form-group small">
                            <label>Name Feld ${i + 1}</label>
                            <input type="text" value="${name}" onchange="updateFieldName(${i}, this.value)">
                        </div>
                    `).join('')}
                </div>
                
                 <!-- End Time Calculation -->
                 <div class="form-group end-time-display">
                    <label>Voraussichtliches Ende:</label>
                    <span id="estimated-end-time" class="highlight-text">-</span>
                    <small class="hint block">Basiert auf Teams, Gruppen, Feldern und Zeit-Einstellungen.</small>
                </div>
            </div>

            <!-- Advanced & Points Settings -->
             <div class="form-section">
                <h3>Punkte & Ranking</h3>
                <div class="flex-row">
                    <div class="form-group small">
                        <label>Sieg</label>
                        <input type="number" value="${settings.points.win}" onchange="updatePoint('win', parseInt(this.value))">
                    </div>
                    <div class="form-group small">
                        <label>Unentsch.</label>
                        <input type="number" value="${settings.points.draw}" onchange="updatePoint('draw', parseInt(this.value))">
                    </div>
                    <div class="form-group small">
                        <label>Niedl.</label>
                        <input type="number" value="${settings.points.loss}" onchange="updatePoint('loss', parseInt(this.value))">
                    </div>
                </div>

                <div class="divider"></div>

                <div class="form-group checkbox-group">
                    <label>
                        <input type="checkbox" ${settings.enableFairplay ? 'checked' : ''} onchange="updateSetting('enableFairplay', this.checked)">
                        Fairplay-Wertung aktivieren
                    </label>
                </div>

                <div class="form-group">
                    <label>Platzierungs-Kriterien</label>
                    <div class="ranking-criteria-list">
                        ${settings.rankingCriteria.slice(0, 3).map((crit, index) => {
        // Slot 2: Hide option if already selected in slot 2 (for slot 3)
        // Slot 3: Always show both options
        const slot2Value = settings.rankingCriteria[1];

        return `
                            <div class="criteria-item">
                                <span class="criteria-num">${index + 1}.</span>
                                ${index === 0
                ? `<input type="text" value="Punkte" disabled class="input-fixed-criteria">`
                : index === 1
                    ? `<select onchange="updateRankingCriteria(${index}, this.value)">
                                             <option value="none" ${crit === 'none' || !crit ? 'selected' : ''}>-- Keine --</option>
                                             <option value="diff" ${crit === 'diff' ? 'selected' : ''}>Tordifferenz</option>
                                             <option value="goals" ${crit === 'goals' ? 'selected' : ''}>Erzielte Tore</option>
                                           </select>`
                    : `<select onchange="updateRankingCriteria(${index}, this.value)">
                                             <option value="none" ${crit === 'none' || !crit ? 'selected' : ''}>-- Keine --</option>
                                             <option value="diff" ${crit === 'diff' ? 'selected' : ''}>Tordifferenz</option>
                                             <option value="goals" ${crit === 'goals' ? 'selected' : ''}>Erzielte Tore</option>
                                           </select>`
            }
                            </div>
                        `}).join('')}
                    </div>
                </div>
            </div>
            
            <!-- Classes Management (New) -->
            <div class="form-section">
                <h3>Klassen / Kategorien</h3>
                <div class="form-group">
                    <label>Verfügbare Klassen (Komma-getrennt)</label>
                    <input type="text" value="${settings.classes.join(', ')}" 
                        placeholder="8a, 8b, 9a..."
                        onchange="updateClasses(this.value)">
                </div>
                <small class="hint">Diese Klassen können den Teams zugeordnet werden.</small>
            </div>
            <!-- General Tournament Rules -->
            <div class="form-section">
                <h3>📋 Allgemeine Turnierregeln</h3>
                <div class="form-group">
                    <label>Regeln / Hinweise (Freitext)</label>
                    <textarea rows="4" placeholder="z.B. Jedes Spiel dauert 10 Minuten. Bei Unentschieden gibt es kein Elfmeterschießen..."
                        onchange="updateSetting('generalRules', this.value)">${settings.generalRules || ''}</textarea>
                    <small class="hint">Diese Regeln erscheinen auf dem gedruckten Regelblatt.</small>
                </div>
            </div>
            
            <!-- Fairplay Strike System Configuration -->
            ${settings.enableFairplay ? `
            <div class="form-section">
                <h3>⚖️ Fairplay-Strich-System</h3>
                
                <div class="form-group">
                    <label>Vergehen (→ Striche)</label>
                    <div class="fairplay-rules-list">
                        ${(settings.fairplayViolations || []).map((rule, idx) => `
                            <div class="fairplay-rule-item">
                                <input type="text" value="${rule.name}" 
                                    placeholder="Vergehen"
                                    onchange="updateFairplayViolation(${idx}, 'name', this.value)">
                                <input type="number" value="${rule.strikes}" 
                                    class="points-input" min="1"
                                    onchange="updateFairplayViolation(${idx}, 'strikes', parseInt(this.value))">
                                <span class="points-label">Strich(e)</span>
                                <button class="btn-icon danger" onclick="removeFairplayViolation(${idx})">✕</button>
                            </div>
                        `).join('')}
                    </div>
                    <button class="btn-add-team" onclick="addFairplayViolation()">+ Vergehen hinzufügen</button>
                </div>
                
                <div class="divider"></div>
                
                <div class="form-group">
                    <label>Punkteskala (Striche → Fairplaypunkte)</label>
                    <div class="fairplay-rules-list">
                        ${(settings.fairplayPointScale || []).map((scale, idx) => `
                            <div class="fairplay-rule-item scale-item">
                                <span>Bis</span>
                                <input type="number" value="${scale.maxStrikes}" 
                                    class="points-input" min="0"
                                    onchange="updateFairplayScale(${idx}, 'maxStrikes', parseInt(this.value))">
                                <span>Striche →</span>
                                <input type="number" value="${scale.points}" 
                                    class="points-input" min="0"
                                    onchange="updateFairplayScale(${idx}, 'points', parseInt(this.value))">
                                <span class="points-label">Punkte</span>
                                <button class="btn-icon danger" onclick="removeFairplayScale(${idx})">✕</button>
                            </div>
                        `).join('')}
                    </div>
                    <button class="btn-add-team" onclick="addFairplayScale()">+ Stufe hinzufügen</button>
                    <small class="hint">Beispiel: 0 Striche = 3 Punkte, bis 2 Striche = 2 Punkte, etc.</small>
                </div>
            </div>
            ` : ''}

            <!-- Templates Section (New) -->
             <div class="form-section">
                <h3>Vorlagen</h3>
                <div class="form-group">
                    <label>Einstellungen speichern als:</label>
                    <div class="input-group">
                         <input type="text" id="template-name" placeholder="z.B. Fußball-Turnier">
                         <button class="btn secondary" onclick="saveTemplate()">Speichern</button>
                    </div>
                </div>
                <div class="form-group">
                    <label>Gespeicherte Vorlagen:</label>
                    <div id="template-list" class="template-list">
                        ${renderTemplateList()}
                    </div>
                </div>
            </div>
        </div>


        <hr class="divider">

        <!-- Groups & Teams -->
        <div class="groups-section">
            <div class="section-header">
                <h3>Gruppen & Teams</h3>
                <button class="btn secondary" onclick="addGroup()">+ Gruppe hinzufügen</button>
            </div>
            
            <div class="groups-grid">
                ${groups.map((group, gIndex) => `
                    <div class="group-card">
                        <div class="group-header">
                            <input type="text" class="group-name-input" value="${group.name}" onchange="updateGroupName(${gIndex}, this.value)">
                             ${groups.length > 1 ? `<button class="btn-icon danger" onclick="removeGroup(${gIndex})">🗑️</button>` : ''}
                        </div>
                        <div class="team-list">
                            ${group.teams.map((team, tIndex) => `
                                <div class="team-row">
                                    <span class="team-num">${tIndex + 1}.</span>
                                    <div class="team-inputs">
                                        <input type="text" value="${team}" 
                                            placeholder="Teamname"
                                            onchange="updateTeamName(${gIndex}, ${tIndex}, this.value)">
                                        
                                        <select class="class-select" onchange="updateTeamClass('${team}', this.value)">
                                            <option value="">--</option>
                                            ${settings.classes.map(c => `
                                                <option value="${c}" ${teamClasses[team] === c ? 'selected' : ''}>${c}</option>
                                            `).join('')}
                                        </select>
                                    </div>
                                    <button class="btn-icon" onclick="removeTeam(${gIndex}, ${tIndex})">✕</button>
                                </div>
                            `).join('')}
                            <button class="btn-add-team" onclick="addTeam(${gIndex})">+ Team</button>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;

    elements.menuSection.innerHTML = html;

    // Calculate End Time
    calculateEndTime();

    // Auto-Save Hook
    tournamentManager.save();
}

// --- State Updaters ---

window.updateClasses = (valueStr) => {
    state.settings.classes = valueStr.split(',').map(s => s.trim()).filter(s => s);
    renderSettings();
};

// Fairplay Violations Management
window.updateFairplayViolation = (index, field, value) => {
    if (!state.settings.fairplayViolations) state.settings.fairplayViolations = [];
    if (state.settings.fairplayViolations[index]) {
        state.settings.fairplayViolations[index][field] = value;
        tournamentManager.save();
    }
};

window.addFairplayViolation = () => {
    if (!state.settings.fairplayViolations) state.settings.fairplayViolations = [];
    state.settings.fairplayViolations.push({ name: "", strikes: 1 });
    renderSettings();
};

window.removeFairplayViolation = (index) => {
    if (state.settings.fairplayViolations) {
        state.settings.fairplayViolations.splice(index, 1);
        renderSettings();
    }
};

// Fairplay Point Scale Management
window.updateFairplayScale = (index, field, value) => {
    if (!state.settings.fairplayPointScale) state.settings.fairplayPointScale = [];
    if (state.settings.fairplayPointScale[index]) {
        state.settings.fairplayPointScale[index][field] = value;
        tournamentManager.save();
    }
};

window.addFairplayScale = () => {
    if (!state.settings.fairplayPointScale) state.settings.fairplayPointScale = [];
    state.settings.fairplayPointScale.push({ maxStrikes: 0, points: 0 });
    renderSettings();
};

window.removeFairplayScale = (index) => {
    if (state.settings.fairplayPointScale) {
        state.settings.fairplayPointScale.splice(index, 1);
        renderSettings();
    }
};

window.updateTeamClass = (teamName, className) => {
    state.teamClasses[teamName] = className;
    // Note: If team name changes, we loose the key. 
    // Fix in updateTeamName: Move the key in teamClasses map.
};

window.updateSetting = (key, value) => {
    state.settings[key] = value;
    renderSettings();
};

window.updateFields = (value) => {
    state.settings.fields = value;
    const diff = value - state.settings.fieldNames.length;
    if (diff > 0) {
        for (let i = 0; i < diff; i++) state.settings.fieldNames.push(`Feld ${state.settings.fieldNames.length + 1}`);
    } else if (diff < 0) {
        state.settings.fieldNames = state.settings.fieldNames.slice(0, value);
    }
    renderSettings();
};

window.updateFieldName = (index, value) => {
    state.settings.fieldNames[index] = value;
};

window.updatePoint = (type, value) => {
    state.settings.points[type] = value;
};

window.updateRankingCriteria = (index, value) => {
    state.settings.rankingCriteria[index] = value;
};

window.addGroup = () => {
    state.groups.push({ name: `Gruppe ${String.fromCharCode(65 + state.groups.length)}`, teams: ["Team 1", "Team 2"] });
    renderSettings();
};

window.removeGroup = (index) => {
    state.groups.splice(index, 1);
    renderSettings();
};

window.addTeam = (gIndex) => {
    state.groups[gIndex].teams.push(`Team ${state.groups[gIndex].teams.length + 1}`);
    renderSettings();
};

window.removeTeam = (gIndex, tIndex) => {
    state.groups[gIndex].teams.splice(tIndex, 1);
    renderSettings();
};


function calculateEndTime() {
    try {
        const { settings, groups } = state;
        const totalMatches = groups.reduce((sum, g) => sum + (g.teams.length * (g.teams.length - 1)) / 2, 0);

        if (totalMatches === 0) {
            document.getElementById('estimated-end-time').innerText = "-";
            return;
        }

        const rounds = Math.ceil(totalMatches / settings.fields);
        const totalMinutes = rounds * (settings.matchDuration + settings.breakDuration);

        const [startH, startM] = settings.startTime.split(':').map(Number);
        const startTotalMin = startH * 60 + startM;
        const endTotalMin = startTotalMin + totalMinutes;

        document.getElementById('estimated-end-time').innerText = formatTime(endTotalMin);
    } catch (e) {
        console.error("End time calc error", e);
    }
}

window.updateTeamName = (gIndex, tIndex, value) => {
    const oldName = state.groups[gIndex].teams[tIndex];
    state.groups[gIndex].teams[tIndex] = value;

    // Migrate class association
    if (state.teamClasses[oldName]) {
        state.teamClasses[value] = state.teamClasses[oldName];
        delete state.teamClasses[oldName];
    }

    // Patch existing matches to prevent reset
    if (state.matches && state.matches.length > 0) {
        state.matches.forEach(m => {
            if (m.teamA === oldName) m.teamA = value;
            if (m.teamB === oldName) m.teamB = value;
        });
    }
};


// --- Actions ---

function generateSchedule() {
    const { settings, groups } = state;

    // 1. Calculate Potential Data Loss
    // We will simulate the new schedule generation first to see which matches persist.

    // Create a snapshot of ALL currently valid results
    const existingResults = new Map();
    let totalResultsCount = 0;

    state.matches.forEach(m => {
        if (m.resultA !== null || (m.fairplayA !== null && m.fairplayA !== 0)) {
            const key = [m.teamA, m.teamB].sort().join('_vs_');
            existingResults.set(key, { ...m }); // Store full objects
            totalResultsCount++;
        }
    });

    // 2. Generate the NEW Schedule Structure (Simulation)
    let newMatchesList = [];
    groups.forEach((group, groupIndex) => {
        const teamCount = group.teams.length;
        for (let i = 0; i < teamCount; i++) {
            for (let j = i + 1; j < teamCount; j++) {
                newMatchesList.push({
                    groupIndex: groupIndex,
                    groupName: group.name,
                    teamA: group.teams[i],
                    teamB: group.teams[j],
                    resultA: null, resultB: null,
                    fairplayA: null, fairplayB: null,
                    id: `g${groupIndex}_m${newMatchesList.length}`
                });
            }
        }
    });

    // 3. Check for Data Loss
    let preservedCount = 0;
    // Map new matches to existing results
    newMatchesList.forEach(m => {
        const key = [m.teamA, m.teamB].sort().join('_vs_');
        if (existingResults.has(key)) {
            preservedCount++;
        }
    });

    const lostResults = totalResultsCount - preservedCount;
    let performUpdate = true;

    // 4. Decision Logic
    if (totalResultsCount > 0) {
        if (lostResults === 0) {
            // "Silent Update" - Perfect preservation, no warning needed.
        } else {
            // Impact!
            const msg = `Achtung: Durch diese Änderung können nicht alle alten Ergebnisse übernommen werden.\n\n` +
                `Bisherige Ergebnisse: ${totalResultsCount}\n` +
                `Übernehmbar: ${preservedCount}\n` +
                `Verloren: ${lostResults}\n\n` +
                `Möchten Sie den Spielplan trotzdem neu generieren (Verlorene Ergebnisse werden gelöscht)?`;

            if (!confirm(msg)) {
                performUpdate = false; // User Cancelled
            }
        }
    }

    if (!performUpdate) {
        // User asked to "cancel so changes are undone".
        // Since we don't have a shadow state for settings, we can't revert the SETTINGS inputs easily.
        // But we abort the schedule action, which is the destructive part.
        return;
    }

    // 5. Apply Update & Restore

    // We need to schedule them into slots (Time/Fields)
    const matchesPerSlot = settings.fields;
    const slotDuration = settings.matchDuration + settings.breakDuration;
    let currentTimeInMin = parseInt(settings.startTime.split(':')[0]) * 60 + parseInt(settings.startTime.split(':')[1]);

    let finalSchedule = [];
    let matchQueue = [...newMatchesList];

    // Interleave Logic (same as before)
    if (groups.length > 1) {
        matchQueue = [];
        const matchesByGroup = newMatchesList.reduce((acc, m) => {
            acc[m.groupIndex] = acc[m.groupIndex] || [];
            acc[m.groupIndex].push(m);
            return acc;
        }, []);
        let maxMatches = Math.max(...matchesByGroup.map(m => m ? m.length : 0));
        for (let i = 0; i < maxMatches; i++) {
            matchesByGroup.forEach(groupMatches => {
                if (groupMatches && groupMatches[i]) matchQueue.push(groupMatches[i]);
            });
        }
    }

    // Assign Slots & Restore Data
    while (matchQueue.length > 0) {
        const currentSlotMatches = matchQueue.splice(0, settings.fields);
        currentSlotMatches.forEach((match, index) => {
            match.time = formatTime(currentTimeInMin);
            match.field = settings.fieldNames[index] || `Feld ${index + 1}`;

            // Restore Result
            const key = [match.teamA, match.teamB].sort().join('_vs_');
            if (existingResults.has(key)) {
                const old = existingResults.get(key);
                if (match.teamA === old.teamA) { // exact match
                    match.resultA = old.resultA; match.resultB = old.resultB;
                    match.fairplayA = old.fairplayA; match.fairplayB = old.fairplayB;
                } else { // swapped
                    match.resultA = old.resultB; match.resultB = old.resultA;
                    match.fairplayA = old.fairplayB; match.fairplayB = old.fairplayA;
                }
            }
        });
        finalSchedule.push(...currentSlotMatches);
        currentTimeInMin += slotDuration;
    }

    state.matches = finalSchedule;
    renderSchedule();
    document.querySelector('[data-tab="schedule"]').click();
}


// --- Helpers ---


function formatTime(totalMinutes) {
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// --- Keypad UI Logic ---

let activeInput = null; // { index, key, type: 'result'|'fairplay' }

document.addEventListener('DOMContentLoaded', () => {
    // initialize Keypad
    createKeypadModal();
});

function createKeypadModal() {
    const modal = document.createElement('div');
    modal.className = 'keypad-modal hidden';
    modal.id = 'keypad-modal';
    modal.innerHTML = `
        <div class="keypad-content">
            <div class="keypad-header">
                <span id="keypad-title">Eingabe</span>
                <button class="btn-close-keypad" onclick="closeKeypad()">✕</button>
            </div>
            <div class="keypad-display" id="keypad-display"></div>
            <div class="keypad-grid">
                <button onclick="keypadPress(1)">1</button>
                <button onclick="keypadPress(2)">2</button>
                <button onclick="keypadPress(3)">3</button>
                <button onclick="keypadPress(4)">4</button>
                <button onclick="keypadPress(5)">5</button>
                <button onclick="keypadPress(6)">6</button>
                <button onclick="keypadPress(7)">7</button>
                <button onclick="keypadPress(8)">8</button>
                <button onclick="keypadPress(9)">9</button>
                <button onclick="keypadPress(0)">0</button>
                <button class="btn-clear" onclick="keypadClear()">C</button>
                <button class="btn-ok" onclick="keypadConfirm()">OK</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

window.openKeypad = (matchIndex, key) => {
    activeInput = { matchIndex, key };
    const match = state.matches[matchIndex];
    const currentValue = match[key];

    // Title
    const title = key.includes('fairplay') ? 'Fairplay Punkte' : 'Tore';
    document.getElementById('keypad-title').innerText = `${title} (${match.teamA} vs ${match.teamB})`;

    document.getElementById('keypad-display').innerText = currentValue !== null ? currentValue : '';
    document.getElementById('keypad-modal').classList.remove('hidden');
};

window.closeKeypad = () => {
    document.getElementById('keypad-modal').classList.add('hidden');
    activeInput = null;
};

window.keypadPress = (num) => {
    const display = document.getElementById('keypad-display');
    if (display.innerText.length < 2) { // Limit to 2 digits usually
        display.innerText += num;
    }
};

window.keypadClear = () => {
    document.getElementById('keypad-display').innerText = '';
};

window.keypadConfirm = () => {
    if (!activeInput) return;
    const val = document.getElementById('keypad-display').innerText;

    // Update State
    window.updateMatchResult(activeInput.matchIndex, activeInput.key, val);

    closeKeypad();

    // Refresh Schedule UI to show value (since we replaced input with readonly for keypad trigger)
    renderSchedule();
};


// --- Aggregation Logic ---

function calculateClassStandings() {
    // Get all individual teams stats first
    const allTeams = [];
    state.groups.forEach((g, i) => g.teams.forEach(t => allTeams.push({ name: t, groupIndex: i })));
    const allStats = calculateStandings(allTeams); // Returns array of stats

    const classMap = new Map();

    // Initialize classes from settings
    state.settings.classes.forEach(cls => {
        classMap.set(cls, {
            name: cls,
            played: 0,
            points: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            fairplayPoints: 0,
            teamCount: 0
        });
    });

    allStats.forEach(teamStat => {
        const className = state.teamClasses[teamStat.name];
        if (className && classMap.has(className)) {
            const cls = classMap.get(className);
            cls.teamCount++;
            cls.played += teamStat.played;
            cls.points += teamStat.points;
            cls.goalsFor += teamStat.goalsFor;
            cls.goalsAgainst += teamStat.goalsAgainst;
            cls.fairplayPoints += teamStat.fairplayPoints;
        }
    });

    const results = Array.from(classMap.values()).filter(c => c.played > 0);
    // Add totalScore for combined sorting
    results.forEach(r => r.totalScore = r.points + r.fairplayPoints);

    return results; // Return unsorted or default sorted, sorting happens in render
}

// --- Template System ---

function renderTemplateList() {
    const templates = getTemplates();
    const names = Object.keys(templates);
    if (names.length === 0) return '<p class="text-sm text-muted">Keine Vorlagen gespeichert.</p>';

    return `
        <ul class="template-ul">
            ${names.map(name => `
                <li class="template-li">
                    <span>${name}</span>
                    <div class="template-actions">
                        <button class="btn-xs" onclick="loadTemplate('${name}')">Laden</button>
                        <button class="btn-xs danger" onclick="deleteTemplate('${name}')">Löschen</button>
                    </div>
                </li>
            `).join('')}
        </ul>
    `;
}

function getTemplates() {
    try {
        return JSON.parse(localStorage.getItem('turnierplaner_templates') || '{}');
    } catch (e) {
        return {};
    }
}

window.saveTemplate = () => {
    const name = document.getElementById('template-name').value.trim();
    if (!name) {
        alert("Bitte einen Namen für die Vorlage eingeben.");
        return;
    }
    const templates = getTemplates();

    templates[name] = {
        settings: state.settings,
        groups: state.groups, // Save Groups & Teams
        teamClasses: state.teamClasses // Save Class assignments
    };

    localStorage.setItem('turnierplaner_templates', JSON.stringify(templates));
    document.getElementById('template-name').value = '';
    renderSettings(); // Re-render to show list
    alert(`Vorlage "${name}" gespeichert!`);
};

window.loadTemplate = (name) => {
    if (!confirm(`Vorlage "${name}" laden? Dies überschreibt die aktuellen Einstellungen und Teams.`)) return;

    const templates = getTemplates();
    const template = templates[name];
    if (template) {
        state.settings = JSON.parse(JSON.stringify(template.settings)); // Deep copy
        if (template.groups) state.groups = JSON.parse(JSON.stringify(template.groups));
        if (template.teamClasses) state.teamClasses = JSON.parse(JSON.stringify(template.teamClasses));

        renderSettings();
    }
};

window.deleteTemplate = (name) => {
    if (!confirm(`Vorlage "${name}" wirklich löschen?`)) return;
    const templates = getTemplates();
    delete templates[name];
    localStorage.setItem('turnierplaner_templates', JSON.stringify(templates));
    renderSettings();
};

function renderSchedule() {
    const container = document.querySelector('#schedule .card-body');
    const matches = state.matches;
    const { enableFairplay } = state.settings;

    if (matches.length === 0) {
        container.innerHTML = '<p class="placeholder-text empty-state">Bitte konfiguriere zuerst das Turnier im Menü.</p>';
        return;
    }

    // Using readonly inputs with onclick to trigger keypad
    let html = `
        <div class="schedule-list">
            <div class="schedule-header-row ${enableFairplay ? 'fairplay-active' : ''}">
                <span>Zeit</span>
                <span>Feld</span>
                <span>Gruppe</span>
                <span class="matchup-col">Begegnung</span>
                <span>Ergebnis</span>
                ${enableFairplay ? '<span class="fairplay-col">Fairplay</span>' : ''}
            </div>
            ${matches.map((match, index) => `
                <div class="match-row ${match.resultA !== null ? 'played' : ''} ${enableFairplay ? 'fairplay-row' : ''}" id="match-${index}">
                    <span class="badget time">${match.time}</span>
                    <span class="badget field">${match.field}</span>
                    <span class="badget group">${match.groupName}</span>
                    <div class="matchup">
                        <span class="team-right">${match.teamA}</span>
                        <span class="vs">:</span>
                        <span class="team-left">${match.teamB}</span>
                    </div>
                    <div class="inputs">
                        <input type="text" readonly placeholder="-" 
                            class="input-score"
                            value="${match.resultA !== null ? match.resultA : ''}" 
                            onclick="openKeypad(${index}, 'resultA')">
                        <span>:</span>
                        <input type="text" readonly placeholder="-" 
                            class="input-score"
                            value="${match.resultB !== null ? match.resultB : ''}" 
                            onclick="openKeypad(${index}, 'resultB')">
                    </div>
                    ${enableFairplay ? `
                        <div class="inputs fairplay-inputs">
                            <input type="text" readonly placeholder="Fx" 
                                class="input-fairplay"
                                value="${match.fairplayA !== null ? match.fairplayA : ''}" 
                                onclick="openKeypad(${index}, 'fairplayA')">
                            <input type="text" readonly placeholder="Fy" 
                                class="input-fairplay"
                                value="${match.fairplayB !== null ? match.fairplayB : ''}" 
                                onclick="openKeypad(${index}, 'fairplayB')">
                        </div>
                    ` : ''}
                </div>
            `).join('')}
        </div>
    `;

    container.innerHTML = html;
}

window.updateMatchResult = (index, key, value) => {
    const val = value === '' ? null : parseInt(value);
    state.matches[index][key] = val;

    // Check if both scores are present, then we could update standings
    const match = state.matches[index];
    if (match.resultA !== null && match.resultB !== null) {
        document.getElementById(`match-${index}`).classList.add('played');
    }
    // Also update instantly for fairplay changes
    // Also update instantly for fairplay changes
    updateStandings();

    // Auto-Save Hook
    tournamentManager.save();
};

function updateStandings() {
    state.standings = calculateStandings(); // Group standings by default
    renderStandings();
}

function calculateStandings(customTeams = null, matchesSubset = null) {
    const { groups, matches, settings } = state;

    // Determine teams to process
    let teamsToProcess = [];
    if (customTeams) {
        teamsToProcess = customTeams;
    } else {
        groups.forEach((g, gIndex) => {
            g.teams.forEach(tName => {
                teamsToProcess.push({ name: tName, groupIndex: gIndex });
            });
        });
    }

    const matchesToProcess = matchesSubset || matches;

    // Initialize stats
    const stats = new Map();
    teamsToProcess.forEach(t => {
        stats.set(t.name, {
            name: t.name,
            groupIndex: t.groupIndex,
            played: 0,
            won: 0,
            drawn: 0,
            lost: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            points: 0,
            fairplayPoints: 0
        });
    });

    // Process logic
    matchesToProcess.forEach(match => {
        // Note: For ranking, we arguably only count played matches.
        if (match.resultA !== null && match.resultB !== null) {
            const teamA = stats.get(match.teamA);
            const teamB = stats.get(match.teamB);

            if (teamA && teamB) {
                teamA.played++;
                teamB.played++;

                teamA.goalsFor += match.resultA;
                teamA.goalsAgainst += match.resultB;
                teamB.goalsFor += match.resultB;
                teamB.goalsAgainst += match.resultA;

                if (match.fairplayA !== null) teamA.fairplayPoints += match.fairplayA;
                if (match.fairplayB !== null) teamB.fairplayPoints += match.fairplayB;

                if (match.resultA > match.resultB) {
                    teamA.won++;
                    teamA.points += settings.points.win;
                    teamB.lost++;
                    teamB.points += settings.points.loss;
                } else if (match.resultA < match.resultB) {
                    teamB.won++;
                    teamB.points += settings.points.win;
                    teamA.lost++;
                    teamA.points += settings.points.loss;
                } else {
                    teamA.drawn++;
                    teamA.points += settings.points.draw;
                    teamB.drawn++;
                    teamB.points += settings.points.draw;
                }
            }
        }
    });

    let results = Array.from(stats.values());

    // Recursively Sort
    return sortTeams(results, settings.rankingCriteria, matchesToProcess);
}

function sortTeams(teams, criteriaList, matchesContext) {
    if (teams.length < 2) return teams;
    return recursiveSort(teams, criteriaList, 0, matchesContext);
}

function recursiveSort(teams, criteriaList, critIndex, matchesContext) {
    if (teams.length <= 1) return teams;
    if (critIndex >= criteriaList.length) return teams;


    const criteria = criteriaList[critIndex];

    // SKIP undefined/null/empty criteria
    if (!criteria || criteria === 'none' || criteria === '') {
        return recursiveSort(teams, criteriaList, critIndex + 1, matchesContext);
    }

    if (false) {
        // Direct Comparison Logic Removed
    } else {
        // Standard Sort
        teams.sort((a, b) => compareBy(a, b, criteria));
        return bucketAndNext(teams, (t) => getValue(t, criteria), criteriaList, critIndex + 1, matchesContext);
    }
}

function bucketAndNext(sortedTeams, valueGetter, criteriaList, nextCritIndex, matchesContext) {
    const buckets = [];
    let currentBucket = [sortedTeams[0]];
    let lastValue = valueGetter(sortedTeams[0]);

    for (let i = 1; i < sortedTeams.length; i++) {
        const val = valueGetter(sortedTeams[i]);
        if (val === lastValue) {
            currentBucket.push(sortedTeams[i]);
        } else {
            buckets.push(currentBucket);
            currentBucket = [sortedTeams[i]];
            lastValue = val;
        }
    }
    buckets.push(currentBucket);

    const finalRes = [];
    buckets.forEach(bucket => {
        if (bucket.length > 1) {
            finalRes.push(...recursiveSort(bucket, criteriaList, nextCritIndex, matchesContext));
        } else {
            finalRes.push(...bucket);
        }
    });

    return finalRes;
}

function compareBy(a, b, criteria) {
    switch (criteria) {
        case 'points': return b.points - a.points;
        case 'totalScore': return b.totalScore - a.totalScore;
        case 'diff': return (b.goalsFor - b.goalsAgainst) - (a.goalsFor - a.goalsAgainst);
        case 'goals': return b.goalsFor - a.goalsFor;
        default: return 0;
    }
}

function getValue(t, criteria) {
    switch (criteria) {
        case 'points': return t.points;
        case 'totalScore': return t.totalScore;
        case 'diff': return t.goalsFor - t.goalsAgainst;
        case 'goals': return t.goalsFor;
        default: return 0;
    }
}



function renderStandings() {
    const container = document.querySelector('#standings .card-body');
    const { groups, settings, matches } = state;

    if (!matches || matches.length === 0) {
        container.innerHTML = '<p class="placeholder-text empty-state">Noch keine Spiele gespielt.</p>';
        return;
    }

    // --- Calculations ---

    // 1. Group Standings
    const groupStandings = {};
    groups.forEach((g, idx) => {
        const groupTeams = g.teams.map(name => ({ name, groupIndex: idx }));
        groupStandings[idx] = calculateStandings(groupTeams);
    });

    // 2. Class Standings Data (Base)
    const classData = calculateClassStandings();

    // 2a. Sport Class Standings (Sorted by Configured Criteria)
    const sportClassStandings = sortTeams([...classData], settings.rankingCriteria, []);

    // 2b. Combined Class Standings (Total Score + Configured Tie-Breakers)
    // We replace 'points' with 'totalScore' then use the rest of the criteria (diff, goals)
    const combinedCriteria = settings.rankingCriteria.map(c => c === 'points' ? 'totalScore' : c);
    const combinedClassStandings = sortTeams([...classData], combinedCriteria, []);

    // 2c. Fairplay Class Standings (Sorted by Fairplay)
    const fairplayClassStandings = [...classData].sort((a, b) => b.fairplayPoints - a.fairplayPoints);

    // Assign Shared Ranks
    Object.values(groupStandings).forEach(list => assignRanks(list, settings.rankingCriteria));
    assignRanks(sportClassStandings, settings.rankingCriteria); // Use Global Criteria
    assignRanks(fairplayClassStandings, ['fairplay']);
    assignRanks(combinedClassStandings, combinedCriteria); // Use Combined Criteria

    // For combined, it's custom sort, so we need a custom ranker or simplify:
    // Just simple loop for combined:
    if (false) {
    }


    let html = `
        <div class="tabs-sub">
            <button class="tab-btn active" onclick="switchSubTab('groups')">Gruppen</button>
            <button class="tab-btn" onclick="switchSubTab('classes')">Klassen (Sport)</button>
            ${settings.enableFairplay ? `
                <button class="tab-btn" onclick="switchSubTab('combined')">Kombi (Sport+Fair)</button>
                <button class="tab-btn" onclick="switchSubTab('fairplay')">Fairplay (Klasse)</button>
            ` : ''}
        </div>
        <select class="tab-switch-select" onchange="switchSubTabSelect(this.value)">
            <option value="groups" selected>Gruppen</option>
            <option value="classes">Klassen (Sport)</option>
            ${settings.enableFairplay ? `
                <option value="combined">Kombi (Sport+Fair)</option>
                <option value="fairplay">Fairplay (Klasse)</option>
            ` : ''}
        </select>
        
        <!-- Groups View -->
        <div id="view-groups" class="sub-view active">
           <div class="standings-grid">
                ${groups.map((group, gIndex) =>
        renderTableCard(group.name, groupStandings[gIndex], settings.enableFairplay)
    ).join('')}
           </div>
        </div>

        <!-- Class Sport View -->
        <div id="view-classes" class="sub-view" style="display:none">
            <div class="standings-card full-width">
                 ${renderTableCard("Klassen-Wertung (Nur Sport)", sportClassStandings, false)}
            </div>
            <small class="hint center">Summe der Punkte aller Teams pro Klasse.</small>
        </div>
        
        <!-- Combined Class View -->
        <div id="view-combined" class="sub-view" style="display:none">
             <div class="standings-card full-width">
                 <h3>Klassen-Wertung (Sportpunkte + Fairplay)</h3>
                 <div class="table-responsive">
                     <table class="table">
                        <thead>
                            <tr>
                                <th>#</th>
                                <th class="text-left">Klasse</th>
                                <th>Teams</th>
                                <th>Pkt</th>
                                <th>Fair</th>
                                <th class="font-bold highlight">Gesamt</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${combinedClassStandings.map((c, index) => `
                                <tr>
                                    <td>${c.rank}</td>
                                    <td class="text-left font-bold">${c.name}</td>
                                    <td>${c.teamCount}</td>
                                    <td>${c.points}</td>
                                    <td>${c.fairplayPoints}</td>
                                    <td class="font-bold highlight text-lg">${c.totalScore}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                     </table>
                 </div>
            </div>
             <small class="hint center">Summe aus Sportpunkten und Fairplaypunkten der gesamten Klasse.</small>
        </div>
        
        <!-- Fairplay Class View -->
        ${settings.enableFairplay ? `
            <div id="view-fairplay" class="sub-view" style="display:none">
                <div class="standings-card full-width">
                     ${renderTableCard("Fairplay Klassen-Wertung", fairplayClassStandings, true, true)}
                </div>
                 <small class="hint center">Ranking nach Fairplay-Punkten (Summe der Klasse).</small>
            </div>
        ` : ''}
    `;

    container.innerHTML = html;
}

function renderTableCard(title, teams, showFairplay, fairplayOnly = false) {
    return `
        <div class="standings-card">
            <h3>${title}</h3>
            <div class="table-responsive">
                <table class="table">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th class="text-left">Team</th>
                            <th>Sp</th>
                            ${!fairplayOnly ? `
                            <th>Tore</th>
                            <th>Diff</th>
                            <th>Pkt</th>
                            ` : ''}
                            ${showFairplay ? `<th class="fp-col">Fair</th>` : ''}
                        </tr>
                    </thead>
                    <tbody>
                        ${teams.map((team, index) => `
                            <tr>
                                 <td>${team.rank}</td>
                                <td class="text-left font-bold">${team.name}</td>
                                <td>${team.played}</td>
                                 ${!fairplayOnly ? `
                                <td>${team.goalsFor}:${team.goalsAgainst}</td>
                                <td>${team.goalsFor - team.goalsAgainst}</td>
                                <td class="font-bold">${team.points}</td>
                                ` : ''}
                                ${showFairplay ? `<td class="fp-col">${team.fairplayPoints}</td>` : ''}
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

window.switchSubTab = (viewName) => {
    document.querySelectorAll('.sub-view').forEach(el => el.style.display = 'none');
    document.querySelectorAll('.tabs-sub .tab-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById(`view-${viewName}`).style.display = 'block';
    event.target.classList.add('active');
};

window.switchSubTabSelect = (viewName) => {
    document.querySelectorAll('.sub-view').forEach(el => el.style.display = 'none');
    document.querySelectorAll('.tabs-sub .tab-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById(`view-${viewName}`).style.display = 'block';
    const btn = document.querySelector(`.tabs-sub .tab-btn[onclick*="${viewName}"]`);
    if (btn) btn.classList.add('active');
};

function resetTournament() {
    if (confirm("Turnier komplett zurücksetzen? Alle Ergebnisse und Einstellungen werden gelöscht!")) {
        // Reset the current tournament to default state
        const currentId = tournamentManager.data.activeId;
        const currentName = tournamentManager.data.tournaments[currentId]?.name || "Unbenannt";

        // Replace state with fresh default
        state = createDefaultState(currentName);

        // Update in storage
        tournamentManager.data.tournaments[currentId].data = state;
        tournamentManager.save();

        // Reload to refresh UI
        location.reload();
    }
}

function assignRanks(teams, criteriaList) {
    if (teams.length === 0) return;
    teams[0].rank = 1;
    for (let i = 1; i < teams.length; i++) {
        const t = teams[i];
        const prev = teams[i - 1];
        let isEqual = true;

        for (let crit of criteriaList) {

            if (false) {
                // Direct Comparison Removed
                continue;
            }

            if (crit === 'none' || !crit) continue;

            const valA = getValue(t, crit);
            const valB = getValue(prev, crit);
            if (valA !== valB) {
                isEqual = false;
                break;
            }
        }

        if (isEqual) {
            t.rank = prev.rank;
        } else {
            t.rank = i + 1;
        }
    }
}



// --- Manager UI ---

window.openTournamentManager = () => {
    // Create Modal
    const existing = document.getElementById('manager-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'manager-modal';
    modal.className = 'keypad-modal center-modal'; // Reuse keypad-modal for overlay
    document.body.appendChild(modal);

    window.renderManagerModal();
    modal.classList.remove('hidden');
};

window.renderManagerModal = () => {
    const modal = document.getElementById('manager-modal');
    const { tournaments, activeId } = tournamentManager.data;

    const list = Object.values(tournaments).sort((a, b) => b.lastEdited - a.lastEdited);

    modal.innerHTML = `
        <div class="keypad-content wide-modal">
            <div class="keypad-header">
                <h3>Meine Turniere</h3>
                <button class="btn-close-keypad" onclick="closeManager()">✕</button>
            </div>
            <div class="manager-body">
                
                <div class="manager-actions">
                    <button class="btn primary" onclick="createNewTournamentPrompt()">+ Neues Turnier</button>
                    <label class="btn secondary clickable-label">
                        Starten von Datei (Import)
                        <input type="file" accept=".json" class="hidden-input" onchange="importFile(this)">
                    </label>
                </div>
                <div class="divider"></div>

                <div class="tournament-list-scroll">
                    ${list.map(t => `
                        <div class="tournament-row ${t.id === activeId ? 'active-row' : ''}">
                            <div class="t-info">
                                <div class="t-name">
                                    ${t.name} ${t.id === activeId ? '<span class="badge-active">Aktiv</span>' : ''}
                                </div>
                                <div class="t-date">
                                    Zuletzt bearbeitet: ${new Date(t.lastEdited).toLocaleString()}
                                </div>
                            </div>
                            <div class="t-actions">
                                <button class="btn-xs" onclick="renameTournament('${t.id}')">✏️</button>
                                ${t.id !== activeId ? `<button class="btn-xs" onclick="tournamentManager.switchTournament('${t.id}')">Öffnen</button>` : ''}
                                <button class="btn-xs secondary" onclick="exportTournament('${t.id}')">Export</button>
                                <button class="btn-xs danger" onclick="tournamentManager.deleteTournament('${t.id}')">🗑️</button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        </div>
    `;
};

window.closeManager = () => {
    document.getElementById('manager-modal').classList.add('hidden');
    setTimeout(() => document.getElementById('manager-modal').remove(), 300);
};

window.createNewTournamentPrompt = () => {
    const name = prompt("Name des Turniers:");
    if (name) {
        tournamentManager.createTournament(name, true);
        location.reload();
    }
};

window.exportTournament = (id) => {
    const t = tournamentManager.data.tournaments[id];
    const dataStr = JSON.stringify(t.data, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `turnier_${t.name.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
};

window.importFile = (input) => {
    const file = input.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
        tournamentManager.importData(e.target.result);
    };
    reader.readAsText(file);
};

window.renameTournament = (id) => {
    const t = tournamentManager.data.tournaments[id];
    if (!t) return;

    const newName = prompt("Neuer Name für das Turnier:", t.name);
    if (newName && newName.trim()) {
        t.name = newName.trim();
        tournamentManager.save();
        renderManagerModal();
        displayCurrentTournamentName(); // Update header if it's the active one
    }
};

// --- Print Functions ---

window.printSchedule = () => {
    const { matches } = state;

    if (matches.length === 0) {
        alert("Bitte erst einen Spielplan erstellen!");
        return;
    }

    // Create and show options modal
    const modal = document.createElement('div');
    modal.id = 'print-schedule-modal';
    modal.className = 'keypad-modal center-modal';
    modal.innerHTML = `
        <div class="keypad-content">
            <div class="keypad-header">
                <h3>Spielplan drucken</h3>
                <button class="btn-close-keypad" onclick="document.getElementById('print-schedule-modal').remove()">✕</button>
            </div>
            <div class="print-options-body">
                <p style="margin-bottom: 0.5rem; font-weight: 600;">Sortierung / Ansicht wählen:</p>
                <label class="checkbox-option"><input type="checkbox" id="sched-chrono" checked> 📅 Chronologisch (alle Spiele)</label>
                <label class="checkbox-option"><input type="checkbox" id="sched-field"> 🏟️ Nach Spielfeld (je Feld eine Tabelle)</label>
                <label class="checkbox-option"><input type="checkbox" id="sched-group"> 👥 Nach Gruppe (je Gruppe eine Tabelle)</label>
                <label class="checkbox-option"><input type="checkbox" id="sched-team"> ⚽ Nach Team (alle Spiele eines Teams)</label>
                <label class="checkbox-option"><input type="checkbox" id="sched-class"> 🏫 Nach Klasse (nur Teams einer Klasse)</label>
                
                <div id="class-filter-container" style="display:none; margin-top: 0.5rem;">
                    <label>Klasse auswählen:</label>
                    <select id="sched-class-select" style="width: 100%; padding: 0.4rem;">
                        ${state.settings.classes.map(c => `<option value="${c}">${c}</option>`).join('')}
                    </select>
                </div>
                
                <button class="btn primary" style="margin-top: 1rem; width: 100%;" onclick="executePrintSchedule()">
                    🖨️ Drucken
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    // Show/hide class select when checkbox changes
    document.getElementById('sched-class').addEventListener('change', (e) => {
        document.getElementById('class-filter-container').style.display = e.target.checked ? 'block' : 'none';
    });
};

window.executePrintSchedule = () => {
    const { matches, settings, groups, teamClasses } = state;
    const tournamentName = tournamentManager.data.tournaments[tournamentManager.data.activeId]?.name || "Turnier";

    // Get selected options
    const showChrono = document.getElementById('sched-chrono')?.checked ?? true;
    const showByField = document.getElementById('sched-field')?.checked ?? false;
    const showByGroup = document.getElementById('sched-group')?.checked ?? false;
    const showByTeam = document.getElementById('sched-team')?.checked ?? false;
    const showByClass = document.getElementById('sched-class')?.checked ?? false;
    const selectedClass = document.getElementById('sched-class-select')?.value || '';

    // Close modal
    document.getElementById('print-schedule-modal')?.remove();

    // Build table HTML helper
    const buildTable = (title, matchList) => {
        if (matchList.length === 0) return '';
        return `
            <h2 style="margin-top: 25px; margin-bottom: 10px; border-left: 4px solid #333; padding-left: 10px;">${title}</h2>
            <table>
                <thead>
                    <tr>
                        <th>Zeit</th>
                        <th>Feld</th>
                        <th>Gruppe</th>
                        <th class="team-col">Team X</th>
                        <th>:</th>
                        <th class="team-col">Team Y</th>
                        <th class="input-cell">Ergebnis X</th>
                        <th>:</th>
                        <th class="input-cell">Ergebnis Y</th>
                        ${settings.enableFairplay ? '<th class="input-cell">Striche X</th><th class="input-cell">Striche Y</th>' : ''}
                    </tr>
                </thead>
                <tbody>
                    ${matchList.map(m => `
                        <tr>
                            <td>${m.time}</td>
                            <td>${m.field}</td>
                            <td>${m.groupName}</td>
                            <td class="team-col">${m.teamA}</td>
                            <td>:</td>
                            <td class="team-col">${m.teamB}</td>
                            <td class="input-cell"></td>
                            <td>:</td>
                            <td class="input-cell"></td>
                            ${settings.enableFairplay ? '<td class="input-cell"></td><td class="input-cell"></td>' : ''}
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    };

    let contentHtml = '';

    // Chronological
    if (showChrono) {
        contentHtml += buildTable('📅 Alle Spiele (chronologisch)', matches);
    }

    // By Field
    if (showByField) {
        const fields = [...new Set(matches.map(m => m.field))];
        fields.forEach(field => {
            const fieldMatches = matches.filter(m => m.field === field);
            contentHtml += buildTable(`🏟️ ${field}`, fieldMatches);
        });
    }

    // By Group
    if (showByGroup) {
        groups.forEach(g => {
            const groupMatches = matches.filter(m => m.groupName === g.name);
            contentHtml += buildTable(`👥 ${g.name}`, groupMatches);
        });
    }

    // By Team
    if (showByTeam) {
        const allTeams = groups.flatMap(g => g.teams);
        allTeams.forEach(team => {
            const teamMatches = matches.filter(m => m.teamA === team || m.teamB === team);
            contentHtml += buildTable(`⚽ ${team}`, teamMatches);
        });
    }

    // By Class
    if (showByClass && selectedClass) {
        const classTeams = groups.flatMap(g => g.teams).filter(t => teamClasses[t] === selectedClass);
        classTeams.forEach(team => {
            const teamMatches = matches.filter(m => m.teamA === team || m.teamB === team);
            contentHtml += buildTable(`🏫 Klasse ${selectedClass}: ${team}`, teamMatches);
        });
    }

    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Spielplan - ${tournamentName}</title>
            <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body { font-family: Arial, sans-serif; padding: 20px; }
                h1 { text-align: center; margin-bottom: 5px; }
                h2 { page-break-before: auto; }
                .subtitle { text-align: center; color: #666; margin-bottom: 20px; }
                table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
                th, td { border: 1px solid #333; padding: 8px; text-align: center; }
                th { background: #f0f0f0; font-weight: bold; }
                .team-col { text-align: left; }
                .input-cell { min-width: 50px; }
                tbody tr:nth-child(even) { background: #f5f5f5; }
                .section { page-break-inside: avoid; }
                h2 { margin-top: 25px; margin-bottom: 10px; border-left: 4px solid #333; padding-left: 10px; }
                @media print { 
                    button { display: none; } 
                }
            </style>
        </head>
        <body>
            <h1>${tournamentName}</h1>
            <p class="subtitle">Datum: ${new Date().toLocaleDateString('de-DE')}</p>
            
            ${contentHtml}
            
            <button onclick="window.print()" style="margin-top: 20px; padding: 10px 20px; font-size: 16px; cursor: pointer;">
                🖨️ Drucken
            </button>
        </body>
        </html>
    `);
    printWindow.document.close();
};


window.printRules = () => {
    // Create and show options modal
    const modal = document.createElement('div');
    modal.id = 'print-options-modal';
    modal.className = 'keypad-modal center-modal';
    modal.innerHTML = `
        <div class="keypad-content">
            <div class="keypad-header">
                <h3>Druckoptionen wählen</h3>
                <button class="btn-close-keypad" onclick="document.getElementById('print-options-modal').remove()">✕</button>
            </div>
            <div class="print-options-body">
                <label class="checkbox-option"><input type="checkbox" id="opt-points" checked> ⚽ Punktevergabe</label>
                <label class="checkbox-option"><input type="checkbox" id="opt-ranking" checked> 🏆 Platzierungskriterien</label>
                ${state.settings.enableFairplay ? '<label class="checkbox-option"><input type="checkbox" id="opt-fairplay" checked> ⚖️ Fairplay-Regeln</label>' : ''}
                <label class="checkbox-option"><input type="checkbox" id="opt-groups" checked> 👥 Gruppen & Teams</label>
                <label class="checkbox-option"><input type="checkbox" id="opt-time" checked> ⏱️ Zeitplan</label>
                ${state.settings.generalRules ? '<label class="checkbox-option"><input type="checkbox" id="opt-general" checked> 📋 Allgemeine Regeln</label>' : ''}
                
                <button class="btn primary" style="margin-top: 1rem; width: 100%;" onclick="executePrintRules()">
                    🖨️ Drucken
                </button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
};

window.executePrintRules = () => {
    const { settings, groups } = state;
    const tournamentName = tournamentManager.data.tournaments[tournamentManager.data.activeId]?.name || "Turnier";

    // Get selected options
    const showPoints = document.getElementById('opt-points')?.checked ?? true;
    const showRanking = document.getElementById('opt-ranking')?.checked ?? true;
    const showFairplay = document.getElementById('opt-fairplay')?.checked ?? false;
    const showGroups = document.getElementById('opt-groups')?.checked ?? true;
    const showTime = document.getElementById('opt-time')?.checked ?? true;
    const showGeneral = document.getElementById('opt-general')?.checked ?? false;

    // Close modal
    document.getElementById('print-options-modal')?.remove();

    const criteriaNames = {
        'points': 'Punkte',
        'diff': 'Tordifferenz',
        'goals': 'Erzielte Tore',
        'none': '-'
    };

    // Build fairplay scale table
    let fairplayScaleHtml = '';
    if (showFairplay && settings.enableFairplay && settings.fairplayPointScale) {
        const sorted = [...settings.fairplayPointScale].sort((a, b) => a.maxStrikes - b.maxStrikes);
        fairplayScaleHtml = sorted.map((s, i) => {
            const prev = i > 0 ? sorted[i - 1].maxStrikes + 1 : 0;
            let rangeText;
            if (s.maxStrikes === 0) rangeText = '0';
            else if (s.maxStrikes >= 999) rangeText = prev + '+';
            else if (prev === s.maxStrikes) rangeText = String(s.maxStrikes);
            else rangeText = prev + ' - ' + s.maxStrikes;
            return '<tr><td>' + rangeText + '</td><td>' + s.points + ' Punkte</td></tr>';
        }).join('');
    }

    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Regeln - ${tournamentName}</title>
            <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body { font-family: Arial, sans-serif; padding: 30px; max-width: 800px; margin: 0 auto; }
                h1 { text-align: center; margin-bottom: 5px; border-bottom: 3px solid #333; padding-bottom: 10px; }
                h2 { margin-top: 25px; margin-bottom: 10px; color: #333; border-left: 4px solid #333; padding-left: 10px; }
                .subtitle { text-align: center; color: #666; margin-bottom: 30px; }
                table { width: 100%; border-collapse: collapse; margin: 10px 0; }
                th, td { border: 1px solid #ccc; padding: 8px; text-align: left; }
                th { background: #f5f5f5; }
                ul, ol { margin-left: 20px; }
                li { margin: 5px 0; }
                .groups-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; margin-top: 10px; }
                .group-box { border: 1px solid #ccc; padding: 10px; border-radius: 5px; }
                .group-box h3 { margin-bottom: 5px; }
                .general-rules { background: #f9f9f9; padding: 15px; border-radius: 5px; margin-top: 10px; white-space: pre-wrap; }
                @media print { button { display: none; } }
            </style>
        </head>
        <body>
            <h1>📋 ${tournamentName}</h1>
            <p class="subtitle">Turnierregeln & Modalitäten</p>
            
            ${showGeneral && settings.generalRules ? `
            <h2>📋 Allgemeine Regeln</h2>
            <div class="general-rules">${settings.generalRules}</div>
            ` : ''}
            
            ${showPoints ? `
            <h2>⚽ Punktevergabe</h2>
            <table>
                <tr><th>Ergebnis</th><th>Punkte</th></tr>
                <tr><td>Sieg</td><td>${settings.points.win} Punkte</td></tr>
                <tr><td>Unentschieden</td><td>${settings.points.draw} Punkt(e)</td></tr>
                <tr><td>Niederlage</td><td>${settings.points.loss} Punkte</td></tr>
            </table>
            ` : ''}
            
            ${showRanking ? `
            <h2>🏆 Platzierungskriterien</h2>
            <ol>
                ${settings.rankingCriteria.filter(c => c && c !== 'none').map(c => `<li>${criteriaNames[c] || c}</li>`).join('')}
            </ol>
            ` : ''}
            
            ${showFairplay && settings.enableFairplay ? `
            <h2>⚖️ Fairplay-Strich-System</h2>
            <p><strong>Vergehen → Striche:</strong></p>
            <table>
                <tr><th>Vergehen</th><th>Striche</th></tr>
                ${(settings.fairplayViolations || []).map(r => `
                    <tr><td>${r.name}</td><td>${r.strikes} Strich(e)</td></tr>
                `).join('')}
            </table>
            <p style="margin-top: 15px;"><strong>Striche → Fairplaypunkte:</strong></p>
            <table>
                <tr><th>Anzahl Striche</th><th>Fairplaypunkte</th></tr>
                ${fairplayScaleHtml}
            </table>
            ` : ''}
            
            ${showGroups ? `
            <h2>👥 Gruppen</h2>
            <div class="groups-grid">
                ${groups.map(g => `
                    <div class="group-box">
                        <h3>${g.name}</h3>
                        <ul>
                            ${g.teams.map(t => `<li>${t}</li>`).join('')}
                        </ul>
                    </div>
                `).join('')}
            </div>
            ` : ''}
            
            ${showTime ? `
            <h2>⏱️ Zeitplan</h2>
            <ul>
                <li><strong>Startzeit:</strong> ${settings.startTime} Uhr</li>
                <li><strong>Spielzeit:</strong> ${settings.matchDuration} Minuten</li>
                <li><strong>Pause:</strong> ${settings.breakDuration} Minuten</li>
                <li><strong>Spielfelder:</strong> ${settings.fieldNames.join(', ')}</li>
            </ul>
            ` : ''}
            
            <button onclick="window.print()" style="margin-top: 30px; padding: 10px 20px; font-size: 16px; cursor: pointer;">
                🖨️ Drucken
            </button>
        </body>
        </html>
    `);
    printWindow.document.close();
};

// --- Print Standings / Results ---
window.printStandings = () => {
    const { matches, settings } = state;

    if (!matches || matches.length === 0) {
        alert("Noch keine Spiele vorhanden!");
        return;
    }

    // Create and show options modal
    const modal = document.createElement('div');
    modal.id = 'print-standings-modal';
    modal.className = 'keypad-modal center-modal';
    modal.innerHTML = `
        <div class="keypad-content">
            <div class="keypad-header">
                <h3>Ergebnisse drucken</h3>
                <button class="btn-close-keypad" onclick="document.getElementById('print-standings-modal').remove()">✕</button>
            </div>
            <div class="print-options-body">
                <p style="margin-bottom: 0.5rem; font-weight: 600;">Was soll gedruckt werden?</p>
                <label class="checkbox-option"><input type="checkbox" id="stand-groups" checked> 👥 Gruppenplatzierungen</label>
                <label class="checkbox-option"><input type="checkbox" id="stand-class-sport"> 🏆 Klassen-Wertung (Sport)</label>
                ${settings.enableFairplay ? '<label class="checkbox-option"><input type="checkbox" id="stand-class-combined"> 📊 Klassen-Wertung (Sport + Fairplay)</label>' : ''}
                ${settings.enableFairplay ? '<label class="checkbox-option"><input type="checkbox" id="stand-fairplay"> ⚖️ Fairplay-Wertung (Klasse)</label>' : ''}
                
                <button class="btn primary" style="margin-top: 1rem; width: 100%;" onclick="executePrintStandings()">
                    🖨️ Drucken
                </button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
};

window.executePrintStandings = () => {
    const { groups, matches, settings } = state;
    const tournamentName = tournamentManager.data.tournaments[tournamentManager.data.activeId]?.name || "Turnier";

    // Get selected options
    const showGroups = document.getElementById('stand-groups')?.checked ?? true;
    const showClassSport = document.getElementById('stand-class-sport')?.checked ?? false;
    const showClassCombined = document.getElementById('stand-class-combined')?.checked ?? false;
    const showFairplay = document.getElementById('stand-fairplay')?.checked ?? false;

    // Close modal
    document.getElementById('print-standings-modal')?.remove();

    let contentHtml = '';

    // 1. Group Standings
    if (showGroups) {
        const groupStandings = {};
        groups.forEach((g, idx) => {
            const groupTeams = g.teams.map(name => ({ name, groupIndex: idx }));
            const standings = calculateStandings(groupTeams);
            assignRanks(standings, settings.rankingCriteria);
            groupStandings[g.name] = standings;
        });

        contentHtml += '<h2 style="border-bottom: 2px solid #333; padding-bottom: 5px;">👥 Gruppenplatzierungen</h2>';

        groups.forEach(g => {
            const standings = groupStandings[g.name];
            if (!standings || standings.length === 0) return;

            contentHtml += `
                <div class="section">
                    <h3>${g.name}</h3>
                    <table>
                        <thead>
                            <tr>
                                <th>#</th>
                                <th class="team-col">Team</th>
                                <th>Sp</th>
                                <th>S</th>
                                <th>U</th>
                                <th>N</th>
                                <th>Tore</th>
                                <th>Diff</th>
                                <th>Pkt</th>
                                ${settings.enableFairplay ? '<th>FP</th>' : ''}
                            </tr>
                        </thead>
                        <tbody>
                            ${standings.map((t, i) => `
                                <tr>
                                    <td><strong>${t.rank || (i + 1)}</strong></td>
                                    <td class="team-col">${t.name}</td>
                                    <td>${t.played}</td>
                                    <td>${t.won}</td>
                                    <td>${t.drawn}</td>
                                    <td>${t.lost}</td>
                                    <td>${t.goalsFor}:${t.goalsAgainst}</td>
                                    <td>${(t.goalsFor - t.goalsAgainst) > 0 ? '+' : ''}${t.goalsFor - t.goalsAgainst}</td>
                                    <td><strong>${t.points}</strong></td>
                                    ${settings.enableFairplay ? `<td>${t.fairplayPoints || 0}</td>` : ''}
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        });
    }

    // 2. Class Sport Standings
    if (showClassSport) {
        const classData = calculateClassStandings();
        const sportClassStandings = sortTeams([...classData], settings.rankingCriteria, []);
        assignRanks(sportClassStandings, settings.rankingCriteria);

        contentHtml += `
            <div class="section">
                <h2>🏆 Klassen-Wertung (Sport)</h2>
                <table>
                    <thead>
                        <tr><th>#</th><th class="team-col">Klasse</th><th>Teams</th><th>Tore</th><th>Diff</th><th>Pkt</th></tr>
                    </thead>
                    <tbody>
                        ${sportClassStandings.map(c => `
                            <tr>
                                <td>${c.rank}</td>
                                <td class="team-col"><strong>${c.name}</strong></td>
                                <td>${c.teamCount}</td>
                                <td>${c.goalsFor}:${c.goalsAgainst}</td>
                                <td>${c.goalsFor - c.goalsAgainst}</td>
                                <td><strong>${c.points}</strong></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // 3. Class Combined Standings
    if (showClassCombined && settings.enableFairplay) {
        const classData = calculateClassStandings();
        const combinedCriteria = settings.rankingCriteria.map(c => c === 'points' ? 'totalScore' : c);
        const combinedClassStandings = sortTeams([...classData], combinedCriteria, []);
        assignRanks(combinedClassStandings, combinedCriteria);

        contentHtml += `
            <div class="section">
                <h2>📊 Klassen-Wertung (Sport + Fairplay)</h2>
                <table>
                    <thead>
                        <tr><th>#</th><th class="team-col">Klasse</th><th>Teams</th><th>Sport</th><th>Fair</th><th>Gesamt</th></tr>
                    </thead>
                    <tbody>
                        ${combinedClassStandings.map(c => `
                            <tr>
                                <td>${c.rank}</td>
                                <td class="team-col"><strong>${c.name}</strong></td>
                                <td>${c.teamCount}</td>
                                <td>${c.points}</td>
                                <td>${c.fairplayPoints}</td>
                                <td><strong>${c.totalScore}</strong></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // 4. Fairplay Class Standings
    if (showFairplay && settings.enableFairplay) {
        const classData = calculateClassStandings();
        const fairplayClassStandings = [...classData].sort((a, b) => b.fairplayPoints - a.fairplayPoints);
        assignRanks(fairplayClassStandings, ['fairplay']);

        contentHtml += `
            <div class="section">
                <h2>⚖️ Fairplay-Wertung (Klasse)</h2>
                <table>
                    <thead>
                        <tr><th>#</th><th class="team-col">Klasse</th><th>Teams</th><th>FP-Punkte</th></tr>
                    </thead>
                    <tbody>
                        ${fairplayClassStandings.map(c => `
                            <tr>
                                <td>${c.rank}</td>
                                <td class="team-col"><strong>${c.name}</strong></td>
                                <td>${c.teamCount}</td>
                                <td><strong>${c.fairplayPoints}</strong></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Ergebnisse - ${tournamentName}</title>
            <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body { font-family: Arial, sans-serif; padding: 20px; }
                h1 { text-align: center; margin-bottom: 5px; }
                h2 { margin-top: 25px; margin-bottom: 10px; border-left: 4px solid #333; padding-left: 10px; }
                h3 { margin-top: 15px; margin-bottom: 8px; color: #555; }
                .subtitle { text-align: center; color: #666; margin-bottom: 20px; }
                table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
                th, td { border: 1px solid #333; padding: 8px; text-align: center; }
                th { background: #f0f0f0; font-weight: bold; }
                .team-col { text-align: left; }
                tbody tr:nth-child(even) { background: #f5f5f5; }
                .section { page-break-inside: avoid; margin-bottom: 20px; }
                @media print { button { display: none; } }
            </style>
        </head>
        <body>
            <h1>🏆 ${tournamentName}</h1>
            <p class="subtitle">Ergebnisse - Stand: ${new Date().toLocaleDateString('de-DE')}</p>
            
            ${contentHtml}
            
            <button onclick="window.print()" style="margin-top: 20px; padding: 10px 20px; font-size: 16px; cursor: pointer;">
                🖨️ Drucken
            </button>
        </body>
        </html>
    `);
    printWindow.document.close();
};
