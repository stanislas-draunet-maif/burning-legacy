"use strict";

(() => {
  const stages = [
    { label: "Arrêt Tomcat 1", duration: 3200, detail: "Dernière servlet, dernier soupir." },
    { label: "Arrêt Tomcat 2", duration: 3800, detail: "Le deuxième suit le mouvement." },
    { label: "Arrêt BDD Oracle", duration: 4800, detail: "COMMIT; et bonne nuit." },
    { label: "Arrêt Apache", duration: 2800, detail: "503 — Service définitivement indisponible." },
    { label: "Arrêt VIP", duration: 3200, detail: "Plus personne au bout du fil." },
    { label: "Croisez les doigts", duration: 4000, detail: "Cette fois, c’est vraiment fini. Normalement." },
    { label: "Vérification du bon fonctionnement de la prod", duration: 4000, detail: "Un dernier contrôle de la production…", productionCheck: true },
  ];
  const byId = (id) => document.getElementById(id);
  const screens = [...document.querySelectorAll(".screen")];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let state = "launch";
  let soundEnabled = true;
  let audioContext;
  let alarm;
  let timer;
  let animationFrame;
  let stopEffects = () => {};

  function showScreen(name) {
    state = name;
    for (const screen of screens) screen.hidden = screen.id !== `${name}-screen`;
    document.body.classList.toggle("epilogue", name === "epilogue");
    const heading = byId(`${name}-screen`).querySelector("h1, h2");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }

  function report(message) {
    byId("utility-status").textContent = message;
  }

  async function prepareAudio() {
    try {
      if (!audioContext) audioContext = new AudioContext();
      if (audioContext.state === "suspended") await audioContext.resume();
      if (audioContext.state !== "running") throw new Error("Audio non disponible");
      return true;
    } catch (error) {
      console.error("Impossible d’activer le son :", error);
      report("Le son est indisponible dans ce navigateur. L’animation continue sans son.");
      return false;
    }
  }

  function stopAlarm() {
    if (!alarm) return;
    alarm.stop();
    alarm.disconnect();
    alarm = undefined;
  }

  function startAlarm() {
    if (!soundEnabled || audioContext?.state !== "running" || state !== "warning" || alarm) return;
    alarm = audioContext.createOscillator();
    const volume = audioContext.createGain();
    alarm.type = "sawtooth";
    volume.gain.value = 0.045;
    alarm.connect(volume).connect(audioContext.destination);
    const now = audioContext.currentTime;
    for (let second = 0; second < 5; second++) {
      alarm.frequency.setValueAtTime(420, now + second);
      alarm.frequency.exponentialRampToValueAtTime(880, now + second + 0.5);
      alarm.frequency.exponentialRampToValueAtTime(420, now + second + 1);
    }
    alarm.start();
  }

  function playImpact() {
    if (!soundEnabled || audioContext?.state !== "running") return;
    const length = audioContext.sampleRate * 1.2;
    const buffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
    const noise = audioContext.createBufferSource();
    noise.buffer = buffer;
    const filter = audioContext.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 450;
    const volume = audioContext.createGain();
    const now = audioContext.currentTime;
    volume.gain.setValueAtTime(0.35, now);
    volume.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    noise.connect(filter).connect(volume).connect(audioContext.destination);
    noise.start();
    noise.onended = () => {
      noise.disconnect();
      filter.disconnect();
      volume.disconnect();
    };
  }

  function buildSteps() {
    byId("steps").replaceChildren();
    stages.forEach((stage, index) => {
      const row = document.createElement("div");
      row.className = "step";
      if (stage.productionCheck) row.classList.add("production-check");
      const top = document.createElement("div");
      top.className = "step-top";
      const label = document.createElement("span");
      const number = document.createElement("span");
      number.className = "step-number";
      number.textContent = `0${index + 1}`;
      label.append(number, stage.label);
      const status = document.createElement("span");
      status.className = "step-status";
      status.textContent = "EN ATTENTE";
      const track = document.createElement("div");
      track.className = "track";
      track.setAttribute("role", "progressbar");
      track.setAttribute("aria-label", stage.label);
      track.setAttribute("aria-valuemin", "0");
      track.setAttribute("aria-valuemax", "100");
      track.setAttribute("aria-valuenow", "0");
      const fill = document.createElement("div");
      fill.className = "fill";
      track.append(fill);
      top.append(label, status);
      row.append(top, track);
      byId("steps").append(row);
    });
  }

  function runStage(index) {
    if (index === stages.length) {
      // Keep the completed bars visible for a final beat.
      timer = setTimeout(startFinale, 700);
      return;
    }
    const stage = stages[index];
    const row = byId("steps").children[index];
    const track = row.querySelector(".track");
    const fill = row.querySelector(".fill");
    const status = row.querySelector(".step-status");
    row.classList.add("active");
    byId("step-counter").textContent = `0${index + 1} / 0${stages.length}`;
    byId("operation-status").textContent = stage.detail;
    let started = Date.now();
    let errorShown = false;
    const update = () => {
      const elapsed = Math.min(1, (Date.now() - started) / stage.duration);
      const shouldPause = stage.productionCheck && !errorShown && elapsed >= 0.5;
      const progress = shouldPause ? 50 : Math.floor((stage.productionCheck ? elapsed : 1 - Math.pow(1 - elapsed, 1.5)) * 100);
      track.setAttribute("aria-valuenow", String(progress));
      fill.style.width = `${progress}%`;
      status.textContent = `${String(progress).padStart(2, "0")} %`;
      if (shouldPause) {
        errorShown = true;
        row.classList.add("paused");
        byId("production-error").hidden = false;
        byId("operation-status").textContent = "Error PROD — vérification suspendue à 50 %.";
        timer = setTimeout(() => {
          byId("production-error").hidden = true;
          row.classList.remove("paused");
          byId("operation-status").textContent = "Fausse alerte. La vérification reprend…";
          started = Date.now() - stage.duration / 2;
          update();
        }, 5000);
        return;
      }
      if (elapsed < 1) {
        timer = setTimeout(update, 50);
      } else {
        row.classList.replace("active", "complete");
        status.textContent = "100 %  ·  OK ✓";
        runStage(index + 1);
      }
    };
    update();
  }

  function startShutdown() {
    stopAlarm();
    showScreen("shutdown");
    byId("footer-status").textContent = "● LEGACY IS GOING OFFLINE";
    runStage(0);
  }

  function startEffects() {
    const canvas = byId("fireworks");
    const context = canvas.getContext("2d");
    if (!context) {
      report("Les effets graphiques ne sont pas disponibles dans ce navigateur.");
      return;
    }
    let width;
    let height;
    let particles = [];
    let previous = performance.now();
    let nextBurst = 0;
    let flameBudget = 0;
    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    function burst(x, y) {
      for (let i = 0; i < 95; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 80 + Math.random() * 380;
        particles.push({
          x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          life: 0.6 + Math.random() * 1.2, maxLife: 1.8,
          size: 2 + Math.random() * 10, hue: 15 + Math.random() * 40, flame: false,
        });
      }
      playImpact();
    }
    function frame(now) {
      const delta = Math.min((now - previous) / 1000, 0.05);
      previous = now;
      context.clearRect(0, 0, width, height);
      context.globalCompositeOperation = "lighter";
      if (now >= nextBurst) {
        burst(width * (0.12 + Math.random() * 0.76), height * (0.2 + Math.random() * 0.65));
        nextBurst = now + 700 + Math.random() * 550;
      }
      flameBudget += delta * 140;
      while (flameBudget >= 1) {
        particles.push({
          x: Math.random() * width, y: height + 20,
          vx: (Math.random() - 0.5) * 80, vy: -height * (0.35 + Math.random() * 0.4),
          life: 1 + Math.random() * 1.4, maxLife: 2.4,
          size: 36 + Math.random() * 120, hue: 10 + Math.random() * 40, flame: true,
        });
        flameBudget--;
      }
      particles = particles.filter((particle) => particle.life > 0);
      for (const particle of particles) {
        particle.life -= delta;
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        if (!particle.flame) particle.vy += 120 * delta;
        const opacity = Math.max(0, particle.life / particle.maxLife);
        const radius = Math.max(0.1, particle.size * opacity);
        const glow = context.createRadialGradient(particle.x, particle.y, 0, particle.x, particle.y, radius);
        glow.addColorStop(0, `hsla(${particle.hue + 10}, 100%, 70%, ${opacity})`);
        glow.addColorStop(0.4, `hsla(${particle.hue}, 100%, 50%, ${opacity * 0.6})`);
        glow.addColorStop(1, `hsla(${particle.hue}, 100%, 35%, 0)`);
        context.fillStyle = glow;
        context.beginPath();
        context.arc(particle.x, particle.y, radius, 0, Math.PI * 2);
        context.fill();
      }
      animationFrame = requestAnimationFrame(frame);
    }
    resize();
    window.addEventListener("resize", resize);
    animationFrame = requestAnimationFrame(frame);
    stopEffects = () => {
      cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", resize);
      context.clearRect(0, 0, width, height);
      particles = [];
    };
  }

  function startFinale() {
    showScreen("finale");
    byId("footer-status").textContent = "● LEGACY IS OFFLINE";
    if (!reducedMotion.matches) startEffects();
    else playImpact();
    timer = setTimeout(() => {
      stopEffects();
      showScreen("epilogue");
      byId("footer-status").textContent = "● ASTERIA IS ALIVE";
    }, 10000);
  }

  byId("shutdown-button").addEventListener("click", () => {
    if (state !== "launch") return;
    byId("shutdown-button").disabled = true;
    showScreen("warning");
    if (soundEnabled) void prepareAudio().then((ready) => { if (ready) startAlarm(); });
    const started = Date.now();
    byId("countdown").textContent = "05";
    const update = () => {
      const remaining = Math.max(0, 5000 - (Date.now() - started));
      byId("countdown").textContent = String(Math.ceil(remaining / 1000)).padStart(2, "0");
      byId("film-countdown-number").textContent = String(Math.ceil(remaining / 1000));
      byId("film-countdown").style.setProperty("--sweep", `${((5000 - remaining) % 1000) * 0.36}deg`);
      if (remaining > 0) timer = setTimeout(update, 50);
      else startShutdown();
    };
    update();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing || state !== "launch") return;
    event.preventDefault();
    if (!event.repeat) byId("shutdown-button").click();
  });

  byId("sound-toggle").addEventListener("click", async () => {
    soundEnabled = !soundEnabled;
    byId("sound-toggle").setAttribute("aria-pressed", String(soundEnabled));
    byId("sound-toggle").setAttribute("aria-label", soundEnabled ? "Désactiver le son" : "Activer le son");
    byId("sound-state").textContent = soundEnabled ? "ON" : "OFF";
    if (!soundEnabled) {
      stopAlarm();
      if (audioContext?.state === "running") {
        try { await audioContext.suspend(); }
        catch (error) {
          console.error("Impossible de suspendre le son :", error);
          report("Impossible de suspendre le son dans ce navigateur.");
        }
      }
    } else if (await prepareAudio()) {
      startAlarm();
    }
  });

  const fullscreenButton = byId("fullscreen-toggle");
  if (!document.fullscreenEnabled) fullscreenButton.hidden = true;
  fullscreenButton.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (error) {
      console.error("Impossible de changer le plein écran :", error);
      report("Le plein écran a été refusé par le navigateur.");
    }
  });
  document.addEventListener("fullscreenchange", () => {
    fullscreenButton.setAttribute("aria-label", document.fullscreenElement ? "Quitter le plein écran" : "Passer en plein écran");
  });

  byId("replay-button").addEventListener("click", () => {
    clearTimeout(timer);
    stopAlarm();
    stopEffects();
    buildSteps();
    byId("shutdown-button").disabled = false;
    byId("step-counter").textContent = `01 / 0${stages.length}`;
    byId("production-error").hidden = true;
    byId("footer-status").innerHTML = "<i></i> LEGACY IS STILL ALIVE";
    report("");
    showScreen("launch");
  });

  reducedMotion.addEventListener("change", (event) => {
    if (state === "finale" && event.matches) stopEffects();
  });
  buildSteps();
})();
