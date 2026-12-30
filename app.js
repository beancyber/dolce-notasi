(function () {
    "use strict";

    var VF = Vex.Flow;

    // =========================================================================
    // STATE
    // =========================================================================
    var state = {
        score: createEmptyScore(),
        selectedDuration: "q",
        selectedAccidental: null,
        dotted: false,
        octave: 4,
        isPlaying: false,
        playbackTimer: null,
        synth: null,
        synthEffects: [],
        instrument: "violin",
        toneStarted: false
    };

    var DURATION_BEATS = { w: 4, h: 2, q: 1, "8": 0.5, "16": 0.25 };

    var KEY_SIG_ACCIDENTALS = {
        C: {}, Am: {},
        G: { f: "#" }, Em: { f: "#" },
        D: { f: "#", c: "#" }, Bm: { f: "#", c: "#" },
        A: { f: "#", c: "#", g: "#" },
        E: { f: "#", c: "#", g: "#", d: "#" },
        B: { f: "#", c: "#", g: "#", d: "#", a: "#" },
        F: { b: "b" }, Dm: { b: "b" },
        Bb: { b: "b", e: "b" }, Gm: { b: "b", e: "b" },
        Eb: { b: "b", e: "b", a: "b" }, Cm: { b: "b", e: "b", a: "b" },
        Ab: { b: "b", e: "b", a: "b", d: "b" }, Fm: { b: "b", e: "b", a: "b", d: "b" }
    };

    var NOTE_NAMES = ["c", "d", "e", "f", "g", "a", "b"];
    var NOTE_LABELS_ID = { c: "Do", d: "Re", e: "Mi", f: "Fa", g: "Sol", a: "La", b: "Si" };

    // =========================================================================
    // SCORE MODEL
    // =========================================================================
    function createEmptyScore() {
        return {
            title: "Tanpa Judul",
            composer: "",
            clef: "treble",
            keySignature: "C",
            timeSignature: "4/4",
            tempo: 120,
            instrument: "violin",
            measures: [{ notes: [] }]
        };
    }

    function getTimeSigBeats(ts) {
        var parts = ts.split("/");
        return parseInt(parts[0]) * (4 / parseInt(parts[1]));
    }

    function getNoteDurationBeats(dur, dotted) {
        var beats = DURATION_BEATS[dur] || 1;
        if (dotted) beats *= 1.5;
        return beats;
    }

    function getMeasureUsedBeats(measure) {
        var total = 0;
        for (var i = 0; i < measure.notes.length; i++) {
            total += getNoteDurationBeats(measure.notes[i].duration, measure.notes[i].dotted);
        }
        return total;
    }

    function getMeasureCapacity() {
        return getTimeSigBeats(state.score.timeSignature);
    }

    function getLastMeasure() {
        return state.score.measures[state.score.measures.length - 1];
    }

    function ensureMeasureSpace() {
        var last = getLastMeasure();
        var used = getMeasureUsedBeats(last);
        var cap = getMeasureCapacity();
        if (Math.abs(used - cap) < 0.001 || used > cap - 0.001) {
            state.score.measures.push({ notes: [] });
        }
    }

    function addNoteToScore(letter, octave, accidental) {
        ensureMeasureSpace();
        var measure = getLastMeasure();
        var used = getMeasureUsedBeats(measure);
        var cap = getMeasureCapacity();
        var dur = state.selectedDuration;
        var dotted = state.dotted;
        var beats = getNoteDurationBeats(dur, dotted);
        var remaining = cap - used;

        if (beats > remaining + 0.001) {
            showToast("Durasi terlalu panjang. Sisa: " + remaining + " ketuk");
            return false;
        }

        var keySigAcc = KEY_SIG_ACCIDENTALS[state.score.keySignature] || {};
        var keyAcc = keySigAcc[letter] || null;
        var pitchAcc;
        var displayAcc;

        if (accidental === "n") {
            pitchAcc = null;
            displayAcc = keyAcc ? "n" : null;
        } else if (!accidental) {
            pitchAcc = keyAcc;
            displayAcc = null;
        } else {
            pitchAcc = accidental;
            displayAcc = (accidental === keyAcc) ? null : accidental;
        }

        var vexKey = letter + "/" + octave;
        if (displayAcc && displayAcc !== "n") {
            vexKey = letter + displayAcc + "/" + octave;
        }
        var playbackPitch = letter + (pitchAcc === "#" ? "#" : pitchAcc === "b" ? "b" : "") + "/" + octave;

        measure.notes.push({
            keys: [vexKey],
            duration: dur,
            dotted: dotted,
            isRest: false,
            accidental: displayAcc,
            rawAccidental: pitchAcc,
            playbackPitch: playbackPitch,
            letter: letter,
            noteOctave: octave,
            pitchAcc: pitchAcc
        });

        renderScore();
        return true;
    }

    function addRestToScore() {
        ensureMeasureSpace();
        var measure = getLastMeasure();
        var used = getMeasureUsedBeats(measure);
        var cap = getMeasureCapacity();
        var dur = state.selectedDuration;
        var dotted = state.dotted;
        var beats = getNoteDurationBeats(dur, dotted);
        var remaining = cap - used;

        if (beats > remaining + 0.001) {
            showToast("Durasi terlalu panjang. Sisa: " + remaining + " ketuk");
            return false;
        }

        var restKey = state.score.clef === "bass" ? "d/3" : "b/4";

        measure.notes.push({
            keys: [restKey],
            duration: dur,
            dotted: dotted,
            isRest: true,
            accidental: null,
            rawAccidental: null
        });

        renderScore();
        return true;
    }

    function removeLastNote() {
        for (var i = state.score.measures.length - 1; i >= 0; i--) {
            if (state.score.measures[i].notes.length > 0) {
                state.score.measures[i].notes.pop();
                if (state.score.measures[i].notes.length === 0 && i > 0) {
                    state.score.measures.splice(i, 1);
                }
                renderScore();
                return;
            }
        }
        showToast("Tidak ada not untuk dihapus");
    }

    function clearLastMeasure() {
        for (var i = state.score.measures.length - 1; i >= 0; i--) {
            if (state.score.measures[i].notes.length > 0) {
                state.score.measures[i].notes = [];
                if (i > 0 && state.score.measures[i].notes.length === 0) {
                    state.score.measures.splice(i, 1);
                }
                renderScore();
                return;
            }
        }
    }

    // =========================================================================
    // RENDERING
    // =========================================================================
    function renderScore() {
        var container = document.getElementById("notation");
        container.innerHTML = "";

        var measures = state.score.measures;
        if (measures.length === 0) return;

        var containerWidth = container.parentElement.clientWidth - 24;
        if (containerWidth < 300) containerWidth = 300;

        var firstMeasureExtra = 80;
        var measureWidth = 220;
        var lineHeight = 130;
        var topPadding = 40;
        var leftPadding = 12;

        var measuresPerLine = 1 + Math.max(0, Math.floor((containerWidth - leftPadding - measureWidth - firstMeasureExtra) / measureWidth));

        var totalLines = Math.ceil(measures.length / measuresPerLine);
        var svgHeight = topPadding + totalLines * lineHeight + 40;

        var renderer = new VF.Renderer(container, VF.Renderer.Backends.SVG);
        renderer.resize(containerWidth, svgHeight);
        var context = renderer.getContext();
        context.setFont("Inter", 10);

        for (var i = 0; i < measures.length; i++) {
            var lineIndex = Math.floor(i / measuresPerLine);
            var posInLine = i % measuresPerLine;
            var isFirstInLine = posInLine === 0;

            var x = leftPadding;
            for (var p = 0; p < posInLine; p++) {
                x += (p === 0) ? (measureWidth + firstMeasureExtra) : measureWidth;
            }
            var y = topPadding + lineIndex * lineHeight;
            var w = isFirstInLine ? measureWidth + firstMeasureExtra : measureWidth;

            if (x + w > containerWidth + 10) {
                w = containerWidth - x - 2;
                if (w < 100) w = 100;
            }

            renderMeasure(context, measures[i], x, y, w, i, isFirstInLine, i === measures.length - 1);
        }
    }

    function renderMeasure(context, measure, x, y, width, index, showClefKeySig, isLast) {
        var stave = new VF.Stave(x, y, width);

        if (showClefKeySig) {
            stave.addClef(state.score.clef);
            stave.addKeySignature(state.score.keySignature);
            if (index === 0) {
                stave.addTimeSignature(state.score.timeSignature);
            }
        }

        if (isLast) {
            stave.setEndBarType(VF.Barline.type.END);
        }

        stave.setContext(context).draw();

        // Draw measure number
        try {
            context.save();
            context.setFont("Inter", 9, "normal");
            context.fillText("" + (index + 1), x + 2, y - 2);
            context.restore();
        } catch (e) { /* measure number rendering is non-critical */ }

        if (measure.notes.length === 0) return;

        var vfNotes = [];

        var keySigAcc = KEY_SIG_ACCIDENTALS[state.score.keySignature] || {};

        for (var i = 0; i < measure.notes.length; i++) {
            var n = measure.notes[i];
            var durStr = n.duration;
            if (n.dotted) durStr += "d";
            if (n.isRest) durStr += "r";

            var renderKeys = n.keys;
            var renderAcc = n.accidental;

            if (!n.isRest) {
                var noteLetter = n.letter || n.keys[0].split("/")[0].charAt(0);
                var noteOctave = n.noteOctave || n.keys[0].split("/")[1];
                var notePitchAcc = (n.pitchAcc !== undefined) ? n.pitchAcc : n.rawAccidental;
                var sigAcc = keySigAcc[noteLetter] || null;

                renderKeys = [noteLetter + "/" + noteOctave];
                if (notePitchAcc === sigAcc) {
                    renderAcc = null;
                } else if (!notePitchAcc && sigAcc) {
                    renderAcc = "n";
                } else if (notePitchAcc) {
                    renderAcc = notePitchAcc;
                } else {
                    renderAcc = null;
                }
            }

            var noteParams = {
                clef: state.score.clef,
                keys: renderKeys,
                duration: durStr
            };

            var staveNote = new VF.StaveNote(noteParams);

            if (renderAcc && !n.isRest) {
                staveNote.addAccidental(0, new VF.Accidental(renderAcc));
            }

            if (n.dotted) {
                staveNote.addDot(0);
            }

            vfNotes.push(staveNote);
        }

        var tsParts = state.score.timeSignature.split("/");
        var voice = new VF.Voice({
            num_beats: parseInt(tsParts[0]),
            beat_value: parseInt(tsParts[1])
        });
        voice.setMode(VF.Voice.Mode.SOFT);
        voice.addTickables(vfNotes);

        new VF.Formatter().joinVoices([voice]).format([voice], width - (showClefKeySig ? 100 : 40));
        voice.draw(context, stave);

        // Auto-beam eighth and sixteenth notes
        try {
            var beams = VF.Beam.generateBeams(vfNotes);
            beams.forEach(function (beam) { beam.setContext(context).draw(); });
        } catch (e) { /* beam errors are non-critical */ }
    }

    // =========================================================================
    // PLAYBACK
    // =========================================================================
    // ----- Instrument presets -----
    function createInstrumentSynth(type) {
        // Dispose old synth + effects
        if (state.synth) {
            try { state.synth.releaseAll(); } catch (e) {}
            state.synth.dispose();
            state.synth = null;
        }
        state.synthEffects.forEach(function (fx) {
            try { fx.dispose(); } catch (e) {}
        });
        state.synthEffects = [];

        var synth, vibrato, chorus;

        switch (type) {
            case "violin":
                vibrato = new Tone.Vibrato({ frequency: 5, depth: 0.015, type: "sine" });
                vibrato.toDestination();
                state.synthEffects.push(vibrato);
                synth = new Tone.PolySynth(Tone.Synth, {
                    oscillator: { type: "sawtooth8" },
                    envelope: { attack: 0.08, decay: 0.25, sustain: 0.8, release: 0.4 }
                });
                synth.connect(vibrato);
                break;

            case "cello":
                vibrato = new Tone.Vibrato({ frequency: 4.5, depth: 0.012, type: "sine" });
                vibrato.toDestination();
                state.synthEffects.push(vibrato);
                synth = new Tone.PolySynth(Tone.Synth, {
                    oscillator: { type: "sawtooth4" },
                    envelope: { attack: 0.15, decay: 0.3, sustain: 0.85, release: 0.5 }
                });
                synth.connect(vibrato);
                break;

            case "flute":
                vibrato = new Tone.Vibrato({ frequency: 4, depth: 0.06, type: "sine" });
                vibrato.toDestination();
                state.synthEffects.push(vibrato);
                synth = new Tone.PolySynth(Tone.Synth, {
                    oscillator: { type: "sine" },
                    envelope: { attack: 0.08, decay: 0.15, sustain: 0.7, release: 0.3 }
                });
                synth.connect(vibrato);
                break;

            case "organ":
                chorus = new Tone.Chorus({ frequency: 1.5, delayTime: 3.5, depth: 0.3 });
                chorus.toDestination();
                chorus.start();
                state.synthEffects.push(chorus);
                synth = new Tone.PolySynth(Tone.Synth, {
                    oscillator: { type: "square8" },
                    envelope: { attack: 0.05, decay: 0.1, sustain: 0.9, release: 0.3 }
                });
                synth.connect(chorus);
                break;

            case "synth":
                synth = new Tone.PolySynth(Tone.AMSynth, {
                    harmonicity: 3,
                    oscillator: { type: "sawtooth" },
                    envelope: { attack: 0.01, decay: 0.2, sustain: 0.5, release: 0.4 },
                    modulation: { type: "square" },
                    modulationEnvelope: { attack: 0.5, decay: 0.1, sustain: 0.7, release: 0.3 }
                });
                synth.toDestination();
                break;

            case "piano":
            default:
                synth = new Tone.PolySynth(Tone.Synth, {
                    oscillator: { type: "triangle" },
                    envelope: { attack: 0.02, decay: 0.4, sustain: 0.3, release: 0.8 }
                });
                synth.toDestination();
                break;
        }

        state.synth = synth;
        state.synth.volume.value = -6;
    }

    async function ensureTone() {
        if (!state.toneStarted) {
            try {
                await Promise.race([
                    Tone.start(),
                    new Promise(function (_, reject) {
                        setTimeout(function () { reject(new Error("timeout")); }, 2000);
                    })
                ]);
            } catch (e) {
                try { Tone.getContext().resume(); } catch (e2) {}
            }
            state.toneStarted = true;
        }
        if (Tone.getContext().state !== "running") {
            try { Tone.getContext().resume(); } catch (e) {}
        }
        if (!state.synth) {
            createInstrumentSynth(state.instrument);
        }
    }

    function vexToTonePitch(vexKey) {
        var parts = vexKey.split("/");
        var name = parts[0];
        var octave = parts[1];
        name = name.charAt(0).toUpperCase() + name.slice(1).replace("b", "b").replace("#", "#");
        return name + octave;
    }

    async function startPlayback() {
        if (state.isPlaying) return;
        await ensureTone();

        state.isPlaying = true;
        document.getElementById("btn-play").disabled = true;
        document.getElementById("btn-play").classList.add("playing");
        document.getElementById("btn-stop").disabled = false;
        document.getElementById("playback-status").textContent = "Memainkan...";

        var tempo = state.score.tempo;
        var beatDuration = 60 / tempo;
        var allNotes = [];

        state.score.measures.forEach(function (measure) {
            measure.notes.forEach(function (note) {
                allNotes.push(note);
            });
        });

        if (allNotes.length === 0) {
            stopPlayback();
            return;
        }

        var totalBeats = 0;
        allNotes.forEach(function (n) {
            totalBeats += getNoteDurationBeats(n.duration, n.dotted);
        });
        var totalDuration = totalBeats * beatDuration * 1000;

        var time = 0;
        var now = Tone.now() + 0.1;

        for (var i = 0; i < allNotes.length; i++) {
            var note = allNotes[i];
            var durBeats = getNoteDurationBeats(note.duration, note.dotted);
            var durSec = durBeats * beatDuration;

            if (!note.isRest) {
                var pitchStr;
                if (note.letter) {
                    pitchStr = note.letter + (note.pitchAcc === "#" ? "#" : note.pitchAcc === "b" ? "b" : "") + "/" + note.noteOctave;
                } else {
                    pitchStr = note.playbackPitch || note.keys[0];
                }
                var pitch = vexToTonePitch(pitchStr);
                try {
                    state.synth.triggerAttackRelease(pitch, durSec * 0.9, now + time);
                } catch (e) { /* skip bad notes */ }
            }
            time += durSec;
        }

        // Progress bar animation
        var startTime = Date.now();
        var progressFill = document.getElementById("progress-fill");

        function updateProgress() {
            if (!state.isPlaying) return;
            var elapsed = Date.now() - startTime;
            var pct = Math.min(100, (elapsed / totalDuration) * 100);
            progressFill.style.width = pct + "%";

            if (pct < 100) {
                state.playbackTimer = requestAnimationFrame(updateProgress);
            } else {
                setTimeout(function () { stopPlayback(); }, 300);
            }
        }
        updateProgress();
    }

    function stopPlayback() {
        state.isPlaying = false;
        if (state.playbackTimer) {
            cancelAnimationFrame(state.playbackTimer);
            state.playbackTimer = null;
        }
        if (state.synth) {
            state.synth.releaseAll();
        }

        document.getElementById("btn-play").disabled = false;
        document.getElementById("btn-play").classList.remove("playing");
        document.getElementById("btn-stop").disabled = true;
        document.getElementById("progress-fill").style.width = "0%";
        document.getElementById("playback-status").textContent = "Siap";
    }

    // =========================================================================
    // SAVE / LOAD
    // =========================================================================
    var STORAGE_KEY = "dolce_notasi_scores";

    function getSavedScores() {
        try {
            var data = localStorage.getItem(STORAGE_KEY);
            return data ? JSON.parse(data) : [];
        } catch (e) { return []; }
    }

    function setSavedScores(scores) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(scores));
    }

    function saveScore(overwriteIndex) {
        state.score.title = document.getElementById("score-title").value || "Tanpa Judul";
        state.score.composer = document.getElementById("score-composer").value || "";
        state.score.instrument = state.instrument;

        var scores = getSavedScores();
        var entry = {
            title: state.score.title,
            date: new Date().toLocaleString("id-ID"),
            data: JSON.parse(JSON.stringify(state.score))
        };

        if (typeof overwriteIndex === "number" && overwriteIndex >= 0) {
            scores[overwriteIndex] = entry;
        } else {
            scores.push(entry);
        }

        setSavedScores(scores);
        showToast("Partitur disimpan: " + state.score.title);
    }

    function loadScore(index) {
        var scores = getSavedScores();
        if (index < 0 || index >= scores.length) return;
        state.score = JSON.parse(JSON.stringify(scores[index].data));
        syncUIFromScore();
        renderScore();
        showToast("Partitur dimuat: " + state.score.title);
    }

    function deleteScore(index) {
        var scores = getSavedScores();
        if (index < 0 || index >= scores.length) return;
        var name = scores[index].title;
        scores.splice(index, 1);
        setSavedScores(scores);
        showToast("Dihapus: " + name);
    }

    function syncUIFromScore() {
        document.getElementById("score-title").value = state.score.title;
        document.getElementById("score-composer").value = state.score.composer;
        document.getElementById("sel-clef").value = state.score.clef;
        document.getElementById("sel-time").value = state.score.timeSignature;
        document.getElementById("sel-key").value = state.score.keySignature;
        document.getElementById("inp-tempo").value = state.score.tempo;
        if (state.score.instrument) {
            document.getElementById("sel-instrument").value = state.score.instrument;
            state.instrument = state.score.instrument;
            if (state.toneStarted) {
                createInstrumentSynth(state.instrument);
            }
        }
    }

    // =========================================================================
    // EXPORT / IMPORT
    // =========================================================================
    function exportJSON() {
        state.score.title = document.getElementById("score-title").value || "Tanpa Judul";
        state.score.composer = document.getElementById("score-composer").value || "";

        var json = JSON.stringify(state.score, null, 2);
        var blob = new Blob([json], { type: "application/json" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = (state.score.title || "partitur") + ".json";
        a.click();
        URL.revokeObjectURL(url);
        showToast("JSON diekspor");
    }

    function importJSON(file) {
        var reader = new FileReader();
        reader.onload = function (e) {
            try {
                var data = JSON.parse(e.target.result);
                if (data.measures && data.timeSignature) {
                    state.score = data;
                    syncUIFromScore();
                    renderScore();
                    showToast("Partitur diimpor: " + (data.title || ""));
                } else {
                    showToast("File JSON tidak valid");
                }
            } catch (err) {
                showToast("Gagal membaca file JSON");
            }
        };
        reader.readAsText(file);
    }

    function exportPNG() {
        var svgEl = document.querySelector("#notation svg");
        if (!svgEl) { showToast("Tidak ada notasi untuk diekspor"); return; }

        var svgData = new XMLSerializer().serializeToString(svgEl);
        var svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
        var url = URL.createObjectURL(svgBlob);

        var img = new Image();
        img.onload = function () {
            var canvas = document.createElement("canvas");
            var scale = 2;
            canvas.width = img.width * scale;
            canvas.height = img.height * scale;
            var ctx = canvas.getContext("2d");
            ctx.fillStyle = "white";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

            canvas.toBlob(function (blob) {
                var pngUrl = URL.createObjectURL(blob);
                var a = document.createElement("a");
                a.href = pngUrl;
                a.download = (state.score.title || "partitur") + ".png";
                a.click();
                URL.revokeObjectURL(pngUrl);
                URL.revokeObjectURL(url);
                showToast("PNG diekspor");
            });
        };
        img.src = url;
    }

    // =========================================================================
    // PIANO KEYBOARD
    // =========================================================================
    function buildPianoKeyboard() {
        var keyboard = document.getElementById("piano-keyboard");
        keyboard.innerHTML = "";

        var whiteNotes = [
            { letter: "c", label: "Do" },
            { letter: "d", label: "Re" },
            { letter: "e", label: "Mi" },
            { letter: "f", label: "Fa" },
            { letter: "g", label: "Sol" },
            { letter: "a", label: "La" },
            { letter: "b", label: "Si" }
        ];

        var blackNotes = [
            { letter: "c", acc: "#", label: "Do#", afterWhite: 0 },
            { letter: "d", acc: "#", label: "Re#", afterWhite: 1 },
            { letter: "f", acc: "#", label: "Fa#", afterWhite: 3 },
            { letter: "g", acc: "#", label: "Sol#", afterWhite: 4 },
            { letter: "a", acc: "#", label: "La#", afterWhite: 5 }
        ];

        // Build 2 octaves
        var startOctave = state.octave;
        var endOctave = state.octave + 1;

        for (var oct = startOctave; oct <= endOctave; oct++) {
            for (var w = 0; w < whiteNotes.length; w++) {
                var wn = whiteNotes[w];
                var whiteKey = document.createElement("div");
                whiteKey.className = "piano-key piano-key-white";
                whiteKey.dataset.letter = wn.letter;
                whiteKey.dataset.octave = oct;
                whiteKey.dataset.acc = "";
                whiteKey.textContent = wn.label + oct;
                whiteKey.addEventListener("pointerdown", onPianoKey);
                keyboard.appendChild(whiteKey);
            }
        }

        // Black keys as overlay
        var whiteWidth = window.innerWidth <= 480 ? 36 : window.innerWidth <= 768 ? 40 : 48;
        var blackWidth = window.innerWidth <= 480 ? 24 : window.innerWidth <= 768 ? 28 : 32;

        for (var oct2 = startOctave; oct2 <= endOctave; oct2++) {
            var octOffset = (oct2 - startOctave) * 7;
            for (var b = 0; b < blackNotes.length; b++) {
                var bn = blackNotes[b];
                var blackKey = document.createElement("div");
                blackKey.className = "piano-key piano-key-black";
                blackKey.dataset.letter = bn.letter;
                blackKey.dataset.octave = oct2;
                blackKey.dataset.acc = "#";
                blackKey.textContent = bn.label;

                var leftPos = (octOffset + bn.afterWhite + 1) * whiteWidth - blackWidth / 2;
                blackKey.style.position = "absolute";
                blackKey.style.left = leftPos + "px";
                blackKey.style.margin = "0";

                blackKey.addEventListener("pointerdown", onPianoKey);
                keyboard.appendChild(blackKey);
            }
        }

        var totalWhites = 14;
        keyboard.style.width = (totalWhites * whiteWidth) + "px";
    }

    function onPianoKey(e) {
        e.preventDefault();
        // Resume audio on every piano key press (user gesture)
        try {
            if (typeof Tone !== "undefined" && Tone.getContext().state !== "running") {
                Tone.getContext().resume();
            }
        } catch (ex) {}

        var key = e.currentTarget;
        var letter = key.dataset.letter;
        var octave = parseInt(key.dataset.octave);
        var acc = key.dataset.acc || null;

        if (state.selectedAccidental === "n") {
            acc = "n";
        } else if (state.selectedAccidental === "b" && !acc) {
            acc = "b";
        } else if (state.selectedAccidental === "#" && !acc) {
            acc = "#";
        }

        // Visual feedback
        key.classList.add("active");
        setTimeout(function () { key.classList.remove("active"); }, 150);

        // Determine effective pitch for preview and display
        var keySigAcc = KEY_SIG_ACCIDENTALS[state.score.keySignature] || {};
        var keyAcc = keySigAcc[letter] || null;
        var previewAcc;
        if (acc === "n") {
            previewAcc = null;
        } else if (!acc) {
            previewAcc = keyAcc;
        } else {
            previewAcc = acc;
        }

        // Play preview sound
        playPreviewNote(letter, octave, previewAcc);

        // Add to score
        addNoteToScore(letter, octave, acc);

        // Update preview text
        var display = letter.toUpperCase() + (previewAcc === "#" ? "#" : previewAcc === "b" ? "b" : "") + octave;
        var solmization = NOTE_LABELS_ID[letter] || "";
        document.getElementById("note-preview").textContent = solmization + " (" + display + ")";
    }

    async function playPreviewNote(letter, octave, acc) {
        try {
            await ensureTone();
            if (!state.synth) return;
            var pitch = letter.charAt(0).toUpperCase() + (acc === "#" ? "#" : acc === "b" ? "b" : "") + octave;
            state.synth.triggerAttackRelease(pitch, "8n");
        } catch (e) { /* audio not available */ }
    }

    // =========================================================================
    // UI SETUP
    // =========================================================================
    function setupDurationButtons() {
        var btns = document.querySelectorAll(".dur-btn");
        btns.forEach(function (btn) {
            btn.addEventListener("click", function () {
                btns.forEach(function (b) { b.classList.remove("active"); });
                btn.classList.add("active");
                state.selectedDuration = btn.dataset.dur;
            });
        });
    }

    function setupAccidentalButtons() {
        var btns = document.querySelectorAll(".acc-btn");
        btns.forEach(function (btn) {
            btn.addEventListener("click", function () {
                if (btn.classList.contains("active")) {
                    btn.classList.remove("active");
                    state.selectedAccidental = null;
                } else {
                    btns.forEach(function (b) { b.classList.remove("active"); });
                    btn.classList.add("active");
                    state.selectedAccidental = btn.dataset.acc;
                }
            });
        });
    }

    function setupOctaveButtons() {
        var btns = document.querySelectorAll(".oct-btn");
        btns.forEach(function (btn) {
            btn.addEventListener("click", function () {
                btns.forEach(function (b) { b.classList.remove("active"); });
                btn.classList.add("active");
                state.octave = parseInt(btn.dataset.oct);
                buildPianoKeyboard();
            });
        });
    }

    function setupModButtons() {
        document.getElementById("btn-dot").addEventListener("click", function () {
            state.dotted = !state.dotted;
            this.classList.toggle("active", state.dotted);
        });

        document.getElementById("btn-rest").addEventListener("click", function () {
            addRestToScore();
        });

        document.getElementById("btn-tie").addEventListener("click", function () {
            showToast("Fitur legato akan datang di versi berikutnya");
        });
    }

    function setupEditButtons() {
        document.getElementById("btn-undo").addEventListener("click", removeLastNote);
        document.getElementById("btn-clear-measure").addEventListener("click", clearLastMeasure);
    }

    function setupPlayback() {
        document.getElementById("btn-play").addEventListener("click", function () {
            try {
                if (typeof Tone !== "undefined" && Tone.getContext().state !== "running") {
                    Tone.getContext().resume();
                }
            } catch (ex) {}
            startPlayback();
        });
        document.getElementById("btn-stop").addEventListener("click", stopPlayback);
    }

    function setupToolbar() {
        document.getElementById("sel-clef").addEventListener("change", function () {
            state.score.clef = this.value;
            renderScore();
        });

        document.getElementById("sel-time").addEventListener("change", function () {
            state.score.timeSignature = this.value;
            renderScore();
        });

        document.getElementById("sel-key").addEventListener("change", function () {
            state.score.keySignature = this.value;
            renderScore();
        });

        document.getElementById("inp-tempo").addEventListener("change", function () {
            var val = parseInt(this.value);
            if (val >= 40 && val <= 240) {
                state.score.tempo = val;
            }
        });

        document.getElementById("sel-instrument").addEventListener("change", function () {
            state.instrument = this.value;
            if (state.toneStarted) {
                createInstrumentSynth(state.instrument);
            }
            showToast("Instrumen: " + this.options[this.selectedIndex].text);
        });
    }

    function setupHeaderButtons() {
        document.getElementById("btn-new").addEventListener("click", function () {
            if (confirm("Buat partitur baru? Perubahan yang belum disimpan akan hilang.")) {
                state.score = createEmptyScore();
                syncUIFromScore();
                renderScore();
                showToast("Partitur baru dibuat");
            }
        });

        document.getElementById("btn-save").addEventListener("click", function () {
            showSaveModal();
        });

        document.getElementById("btn-load").addEventListener("click", function () {
            showLoadModal();
        });

        document.getElementById("btn-export").addEventListener("click", function () {
            showModal("modal-export");
        });

        document.getElementById("btn-manual").addEventListener("click", function () {
            window.open("manual.html", "_blank");
        });

        document.getElementById("btn-export-pdf").addEventListener("click", function () {
            hideModals();
            setTimeout(function () { window.print(); }, 300);
        });

        document.getElementById("btn-export-png").addEventListener("click", function () {
            exportPNG();
            hideModals();
        });

        document.getElementById("btn-export-json").addEventListener("click", function () {
            exportJSON();
            hideModals();
        });

        document.getElementById("btn-import-json").addEventListener("click", function () {
            document.getElementById("file-import").click();
        });

        document.getElementById("file-import").addEventListener("change", function (e) {
            if (e.target.files.length > 0) {
                importJSON(e.target.files[0]);
                hideModals();
            }
        });
    }

    function setupKeyboardShortcuts() {
        document.addEventListener("keydown", function (e) {
            if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;

            switch (e.key) {
                case "1": selectDuration("w"); break;
                case "2": selectDuration("h"); break;
                case "3": selectDuration("q"); break;
                case "4": selectDuration("8"); break;
                case "5": selectDuration("16"); break;
                case ".": toggleDot(); break;
                case "r": case "R": addRestToScore(); break;
                case "Backspace": case "Delete": e.preventDefault(); removeLastNote(); break;
                case " ": e.preventDefault(); if (state.isPlaying) stopPlayback(); else startPlayback(); break;
                case "c": case "C": if (!e.ctrlKey) addNoteByKey("c"); break;
                case "d": case "D": if (!e.ctrlKey) addNoteByKey("d"); break;
                case "e": case "E": addNoteByKey("e"); break;
                case "f": case "F": addNoteByKey("f"); break;
                case "g": case "G": addNoteByKey("g"); break;
                case "a": case "A": addNoteByKey("a"); break;
                case "b": case "B": addNoteByKey("b"); break;
                case "ArrowUp": e.preventDefault(); changeOctave(1); break;
                case "ArrowDown": e.preventDefault(); changeOctave(-1); break;
            }
        });
    }

    function selectDuration(dur) {
        state.selectedDuration = dur;
        document.querySelectorAll(".dur-btn").forEach(function (b) {
            b.classList.toggle("active", b.dataset.dur === dur);
        });
    }

    function toggleDot() {
        state.dotted = !state.dotted;
        document.getElementById("btn-dot").classList.toggle("active", state.dotted);
    }

    function addNoteByKey(letter) {
        var acc = state.selectedAccidental || null;
        addNoteToScore(letter, state.octave, acc);
    }

    function changeOctave(delta) {
        var newOct = state.octave + delta;
        if (newOct >= 2 && newOct <= 6) {
            state.octave = newOct;
            document.querySelectorAll(".oct-btn").forEach(function (b) {
                b.classList.toggle("active", parseInt(b.dataset.oct) === state.octave);
            });
            buildPianoKeyboard();
        }
    }

    // =========================================================================
    // MODALS
    // =========================================================================
    function showModal(id) {
        document.getElementById(id).classList.remove("hidden");
    }

    function hideModals() {
        document.querySelectorAll(".modal").forEach(function (m) {
            m.classList.add("hidden");
        });
    }

    function showSaveModal() {
        var list = document.getElementById("save-list");
        var scores = getSavedScores();

        list.innerHTML = "";
        if (scores.length === 0) {
            list.innerHTML = '<div class="empty-list">Belum ada partitur tersimpan</div>';
        } else {
            scores.forEach(function (s, i) {
                var item = document.createElement("div");
                item.className = "save-item";
                item.innerHTML = '<div><div class="save-item-name">' + escapeHtml(s.title) + '</div>' +
                    '<div class="save-item-date">' + s.date + '</div></div>' +
                    '<button class="modal-btn" data-index="' + i + '">Timpa</button>';
                item.querySelector("button").addEventListener("click", function () {
                    saveScore(i);
                    hideModals();
                });
                list.appendChild(item);
            });
        }

        document.getElementById("btn-save-new").onclick = function () {
            saveScore(-1);
            hideModals();
        };

        showModal("modal-save");
    }

    function showLoadModal() {
        var list = document.getElementById("load-list");
        var scores = getSavedScores();

        list.innerHTML = "";
        if (scores.length === 0) {
            list.innerHTML = '<div class="empty-list">Belum ada partitur tersimpan</div>';
        } else {
            scores.forEach(function (s, i) {
                var item = document.createElement("div");
                item.className = "load-item";
                item.innerHTML = '<div><div class="load-item-name">' + escapeHtml(s.title) + '</div>' +
                    '<div class="load-item-date">' + s.date + '</div></div>' +
                    '<div class="load-item-actions">' +
                    '<button class="modal-btn primary" data-action="load">Buka</button>' +
                    '<button class="modal-btn danger" data-action="delete">Hapus</button></div>';

                item.querySelector('[data-action="load"]').addEventListener("click", function () {
                    loadScore(i);
                    hideModals();
                });
                item.querySelector('[data-action="delete"]').addEventListener("click", function () {
                    if (confirm("Hapus partitur \"" + s.title + "\"?")) {
                        deleteScore(i);
                        showLoadModal();
                    }
                });
                list.appendChild(item);
            });
        }

        showModal("modal-load");
    }

    // Modal close buttons and backdrop click
    function setupModals() {
        document.querySelectorAll(".modal-close").forEach(function (btn) {
            btn.addEventListener("click", hideModals);
        });

        document.querySelectorAll(".modal").forEach(function (modal) {
            modal.addEventListener("click", function (e) {
                if (e.target === modal) hideModals();
            });
        });
    }

    // =========================================================================
    // UTILITIES
    // =========================================================================
    function showToast(msg) {
        var toast = document.getElementById("toast");
        toast.textContent = msg;
        toast.classList.remove("hidden");
        clearTimeout(toast._timer);
        toast._timer = setTimeout(function () {
            toast.classList.add("hidden");
        }, 2500);
    }

    function escapeHtml(str) {
        var div = document.createElement("div");
        div.textContent = str;
        return div.innerHTML;
    }

    // =========================================================================
    // INIT
    // =========================================================================
    function init() {
        if (typeof Vex === "undefined") {
            document.getElementById("notation").innerHTML =
                '<p style="color:#e94560;padding:20px;text-align:center;">Pustaka notasi gagal dimuat. Pastikan koneksi internet aktif dan refresh halaman.</p>';
            return;
        }

        setupDurationButtons();
        setupAccidentalButtons();
        setupOctaveButtons();
        setupModButtons();
        setupEditButtons();
        setupPlayback();
        setupToolbar();
        setupHeaderButtons();
        setupModals();
        setupKeyboardShortcuts();
        buildPianoKeyboard();
        renderScore();

        // Resume AudioContext on any user interaction (browser autoplay policy)
        function resumeAudio() {
            if (typeof Tone !== "undefined") {
                try {
                    if (Tone.getContext().state !== "running") {
                        Tone.getContext().resume();
                    }
                } catch (e) {}
            }
        }
        document.addEventListener("click", resumeAudio, { passive: true });
        document.addEventListener("touchstart", resumeAudio, { passive: true });
        document.addEventListener("pointerdown", resumeAudio, { passive: true });

        // Handle window resize
        var resizeTimer;
        window.addEventListener("resize", function () {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(function () {
                buildPianoKeyboard();
                renderScore();
            }, 200);
        });

        // Score info sync
        document.getElementById("score-title").addEventListener("input", function () {
            state.score.title = this.value;
        });
        document.getElementById("score-composer").addEventListener("input", function () {
            state.score.composer = this.value;
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
