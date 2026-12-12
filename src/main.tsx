import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";

type Stage = { label: string; detail: string; duration: number };
type LogLine = { id: number; text: string; tone: "muted" | "good" | "warn" | "bad" };

const stages: Stage[] = [
  { label: "Oturum başlatılıyor", detail: "Tarayıcı oturumu hazırlanıyor", duration: 1100 },
  { label: "İstemci bilgileri okunuyor", detail: "Ekran ve tarayıcı özellikleri kontrol ediliyor", duration: 1450 },
  { label: "Örnek dosya dizini oluşturuluyor", detail: "Demo dosya listesi hazırlanıyor", duration: 1650 },
  { label: "Bütünlük kontrolü", detail: "Simülasyon imzaları karşılaştırılıyor", duration: 1500 },
  { label: "Güvenlik raporu hazırlanıyor", detail: "Sonuçlar bir araya getiriliyor", duration: 1250 },
];

const demoFiles = [
  ["Documents", "odev_son_v7.docx", "DOCX"],
  ["Desktop", "sunum_final_gercek_final.pptx", "PPTX"],
  ["Downloads", "bilinmeyen_dosya.zip", "ZIP"],
  ["Pictures", "en_iyi_fotom.jpg", "JPG"],
  ["Documents", "yapilacaklar.txt", "TXT"],
  ["Downloads", "oyun_kurulum.exe", "EXE"],
  ["Desktop", "bunu_silme.txt", "TXT"],
  ["Music", "gizli_playlist.mp3", "MP3"],
];

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

function App() {
  const [started, setStarted] = useState(false);
  const [stageIndex, setStageIndex] = useState(-1);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [fileIndex, setFileIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [clock, setClock] = useState("--:--:--");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraState, setCameraState] = useState<"idle" | "asking" | "ready" | "denied">("idle");
  const [micState, setMicState] = useState<"idle" | "asking" | "ready" | "denied">("idle");
  const [pickedFiles, setPickedFiles] = useState<string[]>([]);
  const [showFilePicker, setShowFilePicker] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const logId = useRef(0);

  const addLog = (text: string, tone: LogLine["tone"] = "muted") => {
    logId.current += 1;
    setLogs((current) => [...current.slice(-7), { id: logId.current, text, tone }]);
  };

  const browserName = useMemo(() => {
    const ua = navigator.userAgent;
    if (ua.includes("Edg/")) return "Microsoft Edge";
    if (ua.includes("Chrome/")) return "Google Chrome";
    if (ua.includes("Firefox/")) return "Mozilla Firefox";
    if (ua.includes("Safari/")) return "Safari";
    return "Bilinmeyen tarayıcı";
  }, []);

  useEffect(() => {
    const update = () => setClock(new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date()));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!started || revealed) return;
    let cancelled = false;
    const run = async () => {
      for (let i = 0; i < stages.length; i += 1) {
        if (cancelled) return;
        setStageIndex(i);
        setProgress(0);
        addLog(stages[i].detail, i === 0 ? "good" : "muted");
        const steps = 24;
        for (let p = 1; p <= steps; p += 1) {
          await wait(stages[i].duration / steps);
          if (cancelled) return;
          setProgress(Math.round((p / steps) * 100));
        }
        if (i === 2) addLog("Not: Dosya satırları örnek veridir; cihaz taranmıyor.", "warn");
      }
      if (!cancelled) {
        addLog("Simülasyon tamamlandı.", "good");
        await wait(900);
        if (!cancelled) setRevealed(true);
      }
    };
    void run();
    return () => { cancelled = true; };
  }, [started]);

  const startExperience = async () => {
    setStarted(true);
    addLog("Kullanıcı tarafından başlatıldı.", "good");
    try { await document.documentElement.requestFullscreen?.(); } catch { /* Tam ekran isteği reddedilebilir. */ }
  };

  // Kamera: tarayıcı izni istenir; görüntü yalnızca sayfada gösterilir, kaydedilmez.
  const requestCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) { setCameraState("denied"); addLog("Kamera kullanılamıyor. HTTPS veya desteklenen tarayıcı gerekli.", "bad"); return; }
    setCameraState("asking");
    addLog("Kamera izni isteniyor. Tarayıcı penceresinden izin vermen gerekiyor.", "warn");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      cameraStreamRef.current = stream;
      setCameraOpen(true); setCameraState("ready");
      addLog("Kamera açıldı. Görüntü yalnızca bu sayfada canlı gösteriliyor; kayıt veya aktarım yok.", "good");
    } catch { setCameraState("denied"); addLog("Kamera izni verilmedi veya kamera açılamadı.", "bad"); }
  };

  const stopCamera = () => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOpen(false); setCameraState("idle"); addLog("Kamera kapatıldı.", "muted");
  };

  // Mikrofon kaydı alınmaz; yalnızca anlık ses seviyesi hesaplanır.
  const stopMic = () => {
    if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
    animationFrameRef.current = null;
    micStreamRef.current?.getTracks().forEach((track) => track.stop());
    micStreamRef.current = null;
    void audioContextRef.current?.close(); audioContextRef.current = null;
    setMicLevel(0); setMicState("idle"); addLog("Mikrofon kapatıldı.", "muted");
  };

  const requestMic = async () => {
    if (!navigator.mediaDevices?.getUserMedia) { setMicState("denied"); addLog("Mikrofon kullanılamıyor. HTTPS veya desteklenen tarayıcı gerekli.", "bad"); return; }
    setMicState("asking"); addLog("Mikrofon izni isteniyor. Tarayıcı penceresinden izin vermen gerekiyor.", "warn");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      micStreamRef.current = stream;
      const context = new AudioContext(); audioContextRef.current = context;
      const analyser = context.createAnalyser(); analyser.fftSize = 256;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.frequencyBinCount);
      setMicState("ready"); addLog("Mikrofon açık. Ses kaydedilmiyor veya gönderilmiyor; yalnızca seviye ölçülüyor.", "good");
      const measure = () => {
        analyser.getByteTimeDomainData(samples); let sum = 0;
        for (const sample of samples) { const value = (sample - 128) / 128; sum += value * value; }
        setMicLevel(Math.min(100, Math.round(Math.sqrt(sum / samples.length) * 220)));
        animationFrameRef.current = requestAnimationFrame(measure);
      };
      measure();
    } catch { setMicState("denied"); addLog("Mikrofon izni verilmedi veya mikrofon açılamadı.", "bad"); }
  };

  useEffect(() => () => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    micStreamRef.current?.getTracks().forEach((track) => track.stop());
    if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
    void audioContextRef.current?.close();
  }, []);

  const pickFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).map((file) => file.name);
    setPickedFiles(files);
    setShowFilePicker(false);
    addLog(files.length ? `${files.length} dosya kullanıcı tarafından seçildi; içerikleri okunmadı.` : "Dosya seçilmedi.", files.length ? "good" : "muted");
  };

  const visibleDemoFiles = demoFiles.slice(0, Math.min(fileIndex + 1, demoFiles.length));

  useEffect(() => {
    if (!started || stageIndex !== 2 || fileIndex >= demoFiles.length) return;
    const timer = window.setTimeout(() => setFileIndex((value) => Math.min(value + 1, demoFiles.length)), 310);
    return () => window.clearTimeout(timer);
  }, [started, stageIndex, fileIndex]);

  return (
    <main className={`app-shell ${revealed ? "is-revealed" : ""}`}>
      <div className="scanlines" />
      <header className="topbar">
        <div className="brand"><span className="brand-mark">◆</span><span>BLACKBOX<span className="brand-light"> / LAB</span></span></div>
        <div className="top-status"><span className="status-dot" /> SIMULATION ENVIRONMENT <span className="top-clock">{clock}</span></div>
      </header>

      {!started ? (
        <section className="welcome-panel">
          <div className="eyebrow">SECURITY RESEARCH DIVISION <span>BUILD 2.6.12</span></div>
          <div className="hero-orbit"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit-core">B</div><span className="orbit-cross cross-a">+</span><span className="orbit-cross cross-b">+</span></div>
          <p className="kicker">INTERACTIVE SYSTEM CHECK</p>
          <h1>Oturum <em>analizi</em></h1>
          <p className="welcome-copy">Tarayıcı oturumunuz için görsel bir güvenlik simülasyonu hazırlanıyor. Devam ederek deneyimi başlatabilirsiniz.</p>
          <button className="primary-button" onClick={startExperience}>SIMÜLASYONU BAŞLAT <span>↗</span></button>
          <div className="welcome-foot"><span>● LOCAL VISUAL DEMO</span><span>NO FILE UPLOAD</span><span>NO DATA STORAGE</span></div>
        </section>
      ) : (
        <div className="dashboard">
          <aside className="sidebar">
            <div className="side-label">WORKSPACE</div>
            <div className="side-item active"><span>◈</span> Genel Bakış</div>
            <div className="side-item"><span>▤</span> Dosya simülasyonu</div>
            <div className="side-item"><span>⌁</span> İzin kontrolleri</div>
            <div className="side-item"><span>⌘</span> Sistem günlüğü</div>
            <div className="side-bottom"><div className="side-label">SESSION</div><div className="session-id">BBX-{Math.random().toString(36).slice(2, 8).toUpperCase()}</div><span className="online-label">● ACTIVE SESSION</span></div>
          </aside>

          <section className="main-content">
            <div className="page-heading"><div><p className="kicker">LIVE CONSOLE / 01</p><h2>Güvenlik <em>merkezi</em></h2></div><div className="live-pill"><i /> LIVE SIMULATION</div></div>

            <div className="metric-grid">
              <div className="metric-card"><span>SESSION STATUS</span><strong className="metric-green">ACTIVE</strong><small>Tarayıcı oturumu açık</small></div>
              <div className="metric-card"><span>CHECK PROGRESS</span><strong>{Math.round(((stageIndex + Math.max(0, progress / 100)) / stages.length) * 100)}<small>%</small></strong><small>Görsel kontrol akışı</small></div>
              <div className="metric-card"><span>DEMO FILES</span><strong>{visibleDemoFiles.length.toString().padStart(2, "0")}<small> / 08</small></strong><small>Örnek kayıtlar</small></div>
              <div className="metric-card"><span>DEVICE ACCESS</span><strong>{cameraState === "ready" || micState === "ready" ? "1" : "0"}<small> / 2</small></strong><small>İsteğe bağlı izinler</small></div>
            </div>

            <div className="content-grid">
              <div className="panel scan-panel">
                <div className="panel-head"><div><span className="panel-index">01</span><h3>İşlem akışı</h3></div><span className="panel-tag">AUTOMATED</span></div>
                <div className="scan-visual"><div className="scan-ring"><div className="scan-ring-inner"><span>{stageIndex >= 0 ? Math.round(((stageIndex + progress / 100) / stages.length) * 100) : 0}%</span><small>COMPLETE</small></div></div><div className="scan-info"><strong>{stages[Math.max(0, stageIndex)]?.label ?? "Başlatılıyor"}</strong><p>{stages[Math.max(0, stageIndex)]?.detail ?? "Bekleniyor..."}</p><div className="progress-track"><i style={{ width: `${progress}%` }} /></div><small>{stageIndex + 1} / {stages.length} PHASES</small></div></div>
                <div className="stage-list">{stages.map((stage, index) => <div className={`stage-row ${index < stageIndex ? "done" : index === stageIndex ? "current" : ""}`} key={stage.label}><span className="stage-check">{index < stageIndex ? "✓" : index === stageIndex ? "◌" : "·"}</span><span>{stage.label}</span><small>{index < stageIndex ? "DONE" : index === stageIndex ? "RUNNING" : "QUEUED"}</small></div>)}</div>
              </div>

              <div className="panel files-panel">
                <div className="panel-head"><div><span className="panel-index">02</span><h3>Dosya kayıtları</h3></div><span className="panel-tag">DEMO DATA</span></div>
                <p className="panel-description">Aşağıdaki isimler yalnızca animasyon için üretilmiş örneklerdir.</p>
                <div className="file-list">{visibleDemoFiles.map(([folder, name, ext], index) => <div className="file-row" key={name}><span className="file-icon">{ext}</span><span className="file-name"><strong>{name}</strong><small>{folder} / Demo kayıt</small></span><span className="file-state">{index < fileIndex ? "INDEXED" : "READING"}</span></div>)}</div>
                {stageIndex >= 3 && <div className="selected-files"><strong>İstersen kendi seçtiğin dosya adlarını da listeleyebilirsin.</strong><button className="subtle-button" onClick={() => setShowFilePicker(true)}>DOSYA SEÇ</button>{pickedFiles.map((file) => <small key={file}>＋ {file}</small>)}</div>}
              </div>
            </div>

            <div className="lower-grid">
              <div className="panel permission-panel">
                <div className="panel-head"><div><span className="panel-index">03</span><h3>İzin kontrolleri</h3></div><span className="panel-tag">OPTIONAL</span></div>
                <p className="panel-description">Kamera ve mikrofon yalnızca butona basıldığında tarayıcı izniyle açılır. Görüntü kaydedilmez; mikrofon için kayıt alınmaz, yalnızca ses seviyesi ölçülür. İstediğin an kapatabilirsin.</p>
                <div className="permission-actions">
                  <button onClick={cameraOpen ? stopCamera : requestCamera} className="permission-button"><span>▣</span><strong>{cameraOpen ? "Kamerayı kapat" : "Kamera izni iste"}</strong><small>{cameraState === "ready" ? "CANLI GÖRÜNTÜ AÇIK" : cameraState === "asking" ? "İZİN BEKLENİYOR..." : cameraState === "denied" ? "İZİN VERİLMEDİ" : "TIKLAYINCA İZİN İSTENİR"}</small></button>
                  <button onClick={micState === "ready" ? stopMic : requestMic} className="permission-button"><span>◖</span><strong>{micState === "ready" ? "Mikrofonu kapat" : "Mikrofon izni iste"}</strong><small>{micState === "ready" ? "CANLI SES SEVİYESİ" : micState === "asking" ? "İZİN BEKLENİYOR..." : micState === "denied" ? "İZİN VERİLMEDİ" : "TIKLAYINCA İZİN İSTENİR"}</small></button>
                </div>
                {cameraOpen && <div className="camera-preview"><video ref={(element) => { videoRef.current = element; if (element && cameraStreamRef.current && element.srcObject !== cameraStreamRef.current) { element.srcObject = cameraStreamRef.current; void element.play().catch(() => undefined); } }} autoPlay muted playsInline /><span>CANLI KAMERA GÖRÜNTÜSÜ · YALNIZCA BU SAYFADA · KAYIT YOK</span></div>}
                {micState === "ready" && <div className="mic-meter"><span>CANLI MİKROFON SEVİYESİ</span><div><i style={{ width: micLevel + "%" }} /></div><small>{micLevel}% · SES KAYDI ALINMIYOR</small></div>}
              </div>
              <div className="panel log-panel">
                <div className="panel-head"><div><span className="panel-index">04</span><h3>Sistem günlüğü</h3></div><span className="panel-tag">LIVE LOG</span></div>
                <div className="log-list">{logs.map((log) => <div className={`log-line ${log.tone}`} key={log.id}><span>{clock}</span><p>{log.text}</p></div>)}</div>
                <div className="system-meta"><span>{browserName}</span><span>{window.screen.width} × {window.screen.height}</span><span>{navigator.language}</span></div>
              </div>
            </div>
          </section>
        </div>
      )}

      {revealed && <div className="reveal-overlay"><div className="reveal-card"><div className="reveal-stamp">SIMULATION COMPLETE</div><div className="reveal-symbol">!</div><p className="kicker">SECURITY REPORT / FINAL</p><h2>Hesaplaşma zamanı.</h2><p className="reveal-copy">Başkasının alanına izinsiz girmek kolaydı, değil mi?<br /><br />Şimdi sıra sende. Bu kez kuralları ben koyuyorum.<br /><br />Bu site bir trol deneyimiydi. Kamera ve mikrofon yalnızca sen izin verdiğinde açıldı. Görüntü kaydedilmedi, ses kaydı alınmadı ve dosyalarının içeriğine erişilmedi.</p><img src="/trol.png" alt="Trol sürprizi" className="troll-image" /><strong className="signature">— HESAPLAŞMA TAMAMLANDI</strong><button className="primary-button" onClick={() => window.location.reload()}>TEKRAR OYNA ↻</button></div></div>}

      {showFilePicker && <div className="modal-backdrop"><div className="file-modal"><button className="modal-close" onClick={() => setShowFilePicker(false)}>×</button><p className="kicker">LOCAL FILE PICKER</p><h3>Dosyaları kendin seç</h3><p>Yalnızca seçtiğin dosyaların adları gösterilir. Dosya içerikleri okunmaz veya yüklenmez.</p><input type="file" multiple onChange={pickFiles} /><button className="subtle-button" onClick={() => setShowFilePicker(false)}>VAZGEÇ</button></div></div>}
      <footer className="footer"><span>BLACKBOX LAB <b>•</b> INTERACTIVE DEMO</span><span>SIMULATED EVENTS ONLY</span></footer>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
