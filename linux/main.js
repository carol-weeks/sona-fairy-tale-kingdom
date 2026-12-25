// SPDX-License-Identifier: AGPL-3.0-or-later
// Sona Fairy Tale Kingdom for Linux: GTK 3, run with GJS. Copyright (C) 2026 Carol and Josh (jhdrummer3).
// Seven fairy tale games with 150 levels each, for blind and sighted kids. The
// games, sounds and pictures are shared with the phone, Windows and web app (in ../www).
imports.gi.versions.Gtk = "3.0";
imports.gi.versions.Gdk = "3.0";
imports.gi.versions.Atk = "1.0";
const { Gtk, Gdk, GLib, Gio, Atk } = imports.gi;
const Cairo = imports.cairo;
const System = imports.system;
let Gst = null;
try { imports.gi.versions.Gst = "1.0"; Gst = imports.gi.Gst; Gst.init(null); } catch (e) { Gst = null; }

const APP_ID = "org.sona.FairyTaleKingdom";
const NAME = "Sona Fairy Tale Kingdom";
const HERE = GLib.path_get_dirname(System.programPath || System.programInvocationName);
const WWW = GLib.getenv("SONA_FTK_WWW") || GLib.build_filenamev([HERE, "..", "www"]);
const SILENT = !!GLib.getenv("SONA_FTK_SILENT");   // tests: no speech, no sound
function readText(path) { const [, bytes] = GLib.file_get_contents(path); return new TextDecoder().decode(bytes); }
const NS = (0, eval)(["tales.js", "kingdom.js", "sounds.js", "draw.js"].map(f => readText(GLib.build_filenamev([WWW, f]))).join("\n;\n") +
  "\n;({ VERSION, LEVELS, GAMES, GAME, DIFFICULTY, HELP_TEXT, STORIES, CHARACTERS, ACHIEVEMENTS, TITLES, MONTHS, COLORS, fairyName, surpriseName, newSave, fixSave, startRound, roundStart, roundPress, roundKey, roundTick, dailyGoals, goalsText, totalStars, gameStars, levelsDone, gameButtonText, levelText, groupText, homeText, statsLines, storyText, resultText, makeRng, plural, cap, drawRound, SK })");

// ---- Settings and players ---------------------------------------------------------------
const CONFIG_DIR = GLib.build_filenamev([GLib.get_user_config_dir(), "sona-fairy-tale-kingdom"]);
const PROFILES = GLib.build_filenamev([CONFIG_DIR, "profiles.json"]);
const DEFAULTS = { speech: true, speakMenus: null, rate: 165, sounds: true, effectsVolume: 90, music: true, musicVolume: 30,
  difficulty: "Normal", sayLanes: true, pictures: true, large: false, contrast: false };
function loadStore() { try { const st = JSON.parse(readText(PROFILES)); st.users = st.users || {}; return st; } catch (e) { return { last: null, users: {} }; } }
function saveStore(st) { try { GLib.mkdir_with_parents(CONFIG_DIR, 0o700); GLib.file_set_contents(PROFILES, JSON.stringify(st)); GLib.chmod(PROFILES, 0o600); } catch (e) { /* not saved */ } }
function hashPin(pin, salt) { return GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256, salt + ":" + pin, -1); }
function screenReaderRunning() { try { const [, out] = GLib.spawn_command_line_sync("pgrep -f -i -c /linda-|orca"); return parseInt(new TextDecoder().decode(out), 10) > 0; } catch (e) { return false; } }
function fillSettings(s) {
  s = s || {};
  for (const k in DEFAULTS) if (!(k in s)) s[k] = DEFAULTS[k];
  for (const k of Object.keys(s)) if (!(k in DEFAULTS)) delete s[k];
  // Instructions are always spoken (unless the voice is off). Reading each button
  // as you move is on, unless a screen reader already does that.
  if (s.speakMenus === null) s.speakMenus = !screenReaderRunning();
  if (!NS.DIFFICULTY[s.difficulty]) s.difficulty = "Normal";
  return s;
}

// ---- Speech and sound ---------------------------------------------------------------------
class Speaker {
  constructor() { this.pipe = null; this.proc = null; if (SILENT) return; try { this.proc = Gio.Subprocess.new(["python3", GLib.build_filenamev([HERE, "speak_helper.py"])], Gio.SubprocessFlags.STDIN_PIPE); this.pipe = this.proc.get_stdin_pipe(); } catch (e) { this.proc = null; } }
  send(line) { if (!this.pipe) return; try { this.pipe.write_all(new TextEncoder().encode(line + "\n"), null); } catch (e) { this.pipe = null; } }
  say(text, urgent, rate, pitch) { this.send("SAY " + Math.round(rate || 165) + " " + (urgent ? 1 : 0) + " " + Math.round(pitch || 0) + " " + String(text).replace(/\s+/g, " ")); }
  stop() { this.send("STOP"); }
  close() { this.stop(); if (this.proc) this.proc.force_exit(); }
}
class Audio {
  constructor(settings) {
    this.settings = settings; this.playing = new Set(); this.musicBin = null; this.song = null; this.wait = 0;
    this.dir = GLib.build_filenamev([GLib.get_user_cache_dir(), "sona-fairy-tale-kingdom", "sounds-" + NS.VERSION]);
    this.ok = Gst !== null && Gst.ElementFactory.find("playbin") !== null;
    this.pan = this.ok && Gst.ElementFactory.find("audiopanorama") !== null;
    if (this.ok) { if (SILENT) this.ok = false; try { this.maker = Gio.Subprocess.new(["gjs", GLib.build_filenamev([HERE, "makesounds.js"]), this.dir, WWW], Gio.SubprocessFlags.NONE); } catch (e) { this.maker = null; } }
  }
  path(name) { return GLib.build_filenamev([this.dir, name + ".wav"]); }
  has(name) { return GLib.file_test(this.path(name), GLib.FileTest.EXISTS); }
  bin(name, pan, vol) {
    const pb = Gst.ElementFactory.make("playbin", null); if (!pb) return null;
    pb.set_property("uri", GLib.filename_to_uri(this.path(name), null)); pb.set_property("volume", Math.max(0, Math.min(1.5, vol)));
    if (this.pan && pan) { const p = Gst.ElementFactory.make("audiopanorama", null); p.set_property("panorama", Math.max(-1, Math.min(1, pan))); pb.set_property("audio-filter", p); }
    return pb;
  }
  play(name, pan, vol) {
    if (!this.ok || !this.settings.sounds || this.playing.size > 20 || !this.has(name)) return;
    const pb = this.bin(name, pan || 0, (vol === undefined ? 1 : vol) * this.settings.effectsVolume / 100); if (!pb) return;
    const bus = pb.get_bus(); bus.add_signal_watch();
    bus.connect("message", (_b, msg) => { if (msg.type === Gst.MessageType.EOS || msg.type === Gst.MessageType.ERROR) { pb.set_state(Gst.State.NULL); bus.remove_signal_watch(); this.playing.delete(pb); } });
    this.playing.add(pb); pb.set_state(Gst.State.PLAYING);
  }
  music(name) {
    if (!this.ok) return;
    if (this.song === name && this.musicBin) return;
    this.stopMusic(); this.song = name;
    if (!name || !this.settings.music) return;
    if (!this.has("music_" + name)) { if (!this.wait) this.wait = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 700, () => { this.wait = 0; const s = this.song; this.song = null; if (s) this.music(s); return false; }); return; }
    const pb = this.bin("music_" + name, 0, this.settings.musicVolume / 100); if (!pb) return;
    const bus = pb.get_bus(); bus.add_signal_watch();
    bus.connect("message", (_b, msg) => { if (msg.type === Gst.MessageType.EOS) pb.seek_simple(Gst.Format.TIME, Gst.SeekFlags.FLUSH, 0); });
    this.musicBin = pb; this.musicBus = bus; pb.set_state(Gst.State.PLAYING);
  }
  musicVolume() { if (this.musicBin) this.musicBin.set_property("volume", this.settings.musicVolume / 100); }
  stopMusic() { if (this.musicBin) { this.musicBin.set_state(Gst.State.NULL); this.musicBus.remove_signal_watch(); this.musicBin = null; } }
  refreshMusic() { const s = this.song; this.stopMusic(); this.song = null; if (s) this.music(s); }
  stopAll() { for (const pb of this.playing) pb.set_state(Gst.State.NULL); this.playing.clear(); this.stopMusic(); if (this.maker) this.maker.force_exit(); }
}
function cairoPen(cr) {
  const set = c => cr.setSourceRGB(c[0], c[1], c[2]);
  return {
    rect(x, y, w, h, c) { set(c); cr.rectangle(x, y, w, h); cr.fill(); },
    circle(x, y, r, c) { set(c); cr.newSubPath(); cr.arc(x, y, Math.max(0.5, r), 0, 2 * Math.PI); cr.fill(); },
    ring(x, y, r, c, w) { set(c); cr.setLineWidth(w || 2); cr.newSubPath(); cr.arc(x, y, Math.max(0.5, r), 0, 2 * Math.PI); cr.stroke(); },
    line(x1, y1, x2, y2, c, w) { set(c); cr.setLineWidth(w || 2); cr.setLineCap(Cairo.LineCap.ROUND); cr.moveTo(x1, y1); cr.lineTo(x2, y2); cr.stroke(); },
    poly(pts, c) { set(c); cr.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) cr.lineTo(p[0], p[1]); cr.closePath(); cr.fill(); },
    text(s, x, y, size, c, align) { set(c); cr.selectFontFace("Sans", Cairo.FontSlant.NORMAL, Cairo.FontWeight.BOLD); cr.setFontSize(Math.max(8, size)); const ext = cr.textExtents(s); cr.moveTo(align === "center" ? x - ext.width / 2 : x, y); cr.showText(s); }
  };
}

// ---- The window --------------------------------------------------------------------------------
class Win {
  constructor(app) {
    this.store = loadStore(); this.user = null; this.signedIn = false; this.guestSave = NS.newSave();
    this.settings = fillSettings({});
    this.speaker = new Speaker(); this.audio = new Audio(this.settings);
    this.win = new Gtk.ApplicationWindow({ application: app, title: NAME, default_width: 1000, default_height: 780 });
    this.css = new Gtk.CssProvider();
    Gtk.StyleContext.add_provider_for_screen(Gdk.Screen.get_default(), this.css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
    const outer = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL });
    this.stack = new Gtk.Stack({ vexpand: true });
    this.status = new Gtk.Label({ label: "", wrap: true, xalign: 0, margin: 8, selectable: true });
    this.status.get_style_context().add_class("status");
    outer.pack_start(this.stack, true, true, 0); outer.pack_start(this.status, false, false, 0);
    this.win.add(outer);
    this.win.connect("key-press-event", (_w, ev) => this.onKey(ev));
    this.win.connect("set-focus", (_w, widget) => this.onFocus(widget));
    this.win.connect("delete-event", () => { this.quit(); return false; });
    this.applyStyle();
    this.signInPage(true);
    this.win.show_all();
  }
  say(text, urgent) {
    if (!text) return;
    this.lastText = text; this.status.set_text(text);
    if (!this.settings.speech) return;
    this.speaker.say(text, urgent, this.settings.rate, 0);
  }
  name(widget, name, desc) {
    const acc = widget.get_accessible();
    if (acc) { if (name) Atk.Object.prototype.set_name.call(acc, name); if (desc) Atk.Object.prototype.set_description.call(acc, desc); }
    if (desc) widget.set_tooltip_text(desc);
    return widget;
  }
  button(label, fn, desc, spoken) {
    const b = Gtk.Button.new_with_mnemonic(label);
    b.connect("clicked", () => { this.audio.play("click", 0, 0.5); fn(); });
    this.name(b, spoken || label.replace(/_/g, ""), desc);
    return b;
  }
  // A button whose words come from the game or the save: no mnemonic underscores.
  plain(label, fn, desc) { return this.button(label.replace(/_/g, "__"), fn, desc, label); }
  label(text, cls) { const l = new Gtk.Label({ label: text, wrap: true, xalign: 0 }); if (cls) l.get_style_context().add_class(cls); return l; }
  page(id, title, widgets, focus) {
    if (id !== "play") this.stopRound();
    const old = this.stack.get_child_by_name(id); if (old) this.stack.remove(old);
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8, margin: 18 });
    box.pack_start(this.label(title, "title"), false, false, 0);
    for (const w of widgets) if (w) box.pack_start(w, false, false, 0);
    const scroll = new Gtk.ScrolledWindow({ hscrollbar_policy: Gtk.PolicyType.NEVER }); scroll.add(box);
    this.stack.add_named(scroll, id); scroll.show_all(); this.stack.set_visible_child_name(id);
    for (const n of this.stack.get_children()) if (n !== scroll) this.stack.remove(n);
    this.pageId = id; this.win.set_title(title + " - " + NAME);
    if (focus) { this.quiet = true; focus.grab_focus(); this.quiet = false; }
  }
  onFocus(widget) {
    if (!widget || this.quiet || !this.settings.speech || !this.settings.speakMenus) return;
    const acc = widget.get_accessible(); let text = acc ? Atk.Object.prototype.get_name.call(acc) || "" : "";
    if (widget instanceof Gtk.CheckButton) text += widget.get_active() ? ", on" : ", off";
    if (widget instanceof Gtk.Scale) text += ", " + Math.round(widget.get_value());
    if (widget instanceof Gtk.ComboBox && widget.get_active_text) text += ", " + (widget.get_active_text() || "");
    const desc = acc ? Atk.Object.prototype.get_description.call(acc) : ""; if (desc) text += ". " + desc;
    if (text) { this.audio.play("click", 0, 0.3); this.speaker.say(text, true, this.settings.rate); }
  }
  applyStyle() {
    const size = this.settings.large ? 24 : 17;
    const colors = this.settings.contrast
      ? "window, scrolledwindow, viewport, box, label { background: #000; color: #fff; } button { background: #000; color: #ff0; border: 3px solid #ff0; } button:focus { background: #ff0; color: #000; } button label { background: transparent; color: inherit; }"
      : "window, viewport { background: #f6efff; } button { background: #fffdf5; border: 2px solid #7b4bb3; border-radius: 14px; } button:focus { background: #ffe9a8; outline: 4px solid #1c71d8; } .status { background: #ece0fb; }";
    this.css.load_from_data(`* { font-size: ${size}px; } .title { font-size: ${size + 10}px; font-weight: bold; } button { padding: 10px; } .big { font-size: ${size + 4}px; font-weight: bold; } ${colors}`);
  }
  persist() { if (this.user) saveStore(this.store); }
  profile() { return this.user ? this.store.users[this.user] : null; }
  save() { const p = this.profile(); if (!p) return this.guestSave; p.save = NS.fixSave(p.save); return p.save; }
  entry(labelText, secret) {
    const box = new Gtk.Box({ spacing: 8 }), e = new Gtk.Entry({ visibility: !secret }), l = Gtk.Label.new_with_mnemonic(labelText);
    l.set_mnemonic_widget(e); this.name(e, labelText.replace(/_/g, "").replace(/:$/, ""));
    box.pack_start(l, false, false, 0); box.pack_start(e, true, true, 0); return [box, e];
  }
  combo(labelText, options, value, onChange) {
    const box = new Gtk.Box({ spacing: 8 }), c = new Gtk.ComboBoxText(), l = Gtk.Label.new_with_mnemonic(labelText);
    options.forEach(o => c.append_text(o)); c.set_active(value); l.set_mnemonic_widget(c); this.name(c, labelText.replace(/_/g, "").replace(/:$/, ""));
    c.connect("changed", () => onChange(c.get_active()));
    box.pack_start(l, false, false, 0); box.pack_start(c, false, false, 0); return [box, c];
  }
  // ---- sign in
  signInPage(first) {
    this.signedIn = false; this.user = null; this.audio.music("title");
    const names = Object.keys(this.store.users).sort((a, b) => (b === this.store.last) - (a === this.store.last) || a.localeCompare(b));
    const people = names.map(n => this.plain(n, () => this.signIn(n), (this.store.users[n].salt ? "Has a password. " : "") + NS.totalStars(NS.fixSave(this.store.users[n].save)) + " stars"));
    const fresh = this.button("_New player: get your fairy tale name", () => this.newPlayerPage(), "Make a player to save your progress");
    this.page("signin", "Welcome to the Fairy Tale Kingdom", [this.label(names.length ? "Choose your fairy tale name to sign in. Your levels, stars, goals and achievements are saved for you." : "Make a new player to get your fairy tale name and save your progress, or play as a guest."),
      ...people, fresh, this.button("Play as a _guest", () => this.useProfile(null), "Nothing is saved"), this.button("_Help", () => this.helpPage(() => this.signInPage())), this.button("_Quit", () => this.quit())], people[0] || fresh);
    this.say((first ? "Welcome to " + NAME + "! " : "") + (names.length ? "Who is visiting the kingdom today? Choose your fairy tale name, make a new player, or play as a guest." : "Make a new player to get your very own fairy tale name, or play as a guest.") + " Use Tab or the arrow keys to move, and Enter to choose. Press F1 for help.", false);
  }
  signIn(name) {
    const u = this.store.users[name]; if (!u.salt) { this.useProfile(name); return; }
    const [box, e] = this.entry("_Password:", true);
    const ok = this.button("_Sign in", () => { if (hashPin(e.get_text(), u.salt) === u.hash) this.useProfile(name); else { this.audio.play("wrong"); this.say("That password is not right. Try again.", true); e.set_text(""); e.grab_focus(); } });
    e.connect("activate", () => ok.clicked());
    this.page("password", "Password for " + name, [box, ok, this.button("_Back", () => this.signInPage())], e);
    this.say("Type the password for " + name + ", then press Enter.", true);
  }
  // The fairy tale name maker: a title, your birth month and your favorite color.
  namePicker() {
    const st = { title: 0, month: new Date().getMonth(), color: 4, surprise: null };
    const out = this.label("", "big");
    st.name = () => st.surprise || NS.fairyName(st.title, st.month, st.color);
    const show = spoken => { out.set_text("Your fairy tale name: " + st.name()); if (spoken) this.say(st.name(), true); };
    const [b1, c1] = this.combo("_Title:", NS.TITLES, st.title, v => { st.title = v; if (st.surprise) st.surprise = NS.TITLES[v] + st.surprise.slice(st.surprise.indexOf(" ")); show(true); });
    const [b2] = this.combo("Birth _month:", NS.MONTHS, st.month, v => { st.month = v; st.surprise = null; show(true); });
    const [b3] = this.combo("Favorite _color:", NS.COLORS, st.color, v => { st.color = v; st.surprise = null; show(true); });
    const surprise = this.button("Surprise _me with another name", () => { st.surprise = NS.surpriseName(st.title, Math.random); this.audio.play("wand"); show(true); });
    show(false);
    st.widgets = [b1, b2, b3, out, surprise]; st.first = c1;
    return st;
  }
  nameTaken(n, except) { return Object.keys(this.store.users).some(k => k !== except && k.toLowerCase() === n.toLowerCase()); }
  newPlayerPage(keepGuest) {
    const pk = this.namePicker(), [pb, pin] = this.entry("_Password (you can leave it empty):", true), [pb2, pin2] = this.entry("_Type the password again:", true);
    const make = this.button("Make my _player", () => {
      const n = pk.name(); let err = "";
      if (this.nameTaken(n)) err = "There is already a player called " + n + ". Choose another title, month or color, or press Surprise me.";
      else if (pin.get_text() !== pin2.get_text()) err = "The two passwords are not the same.";
      if (err) { this.audio.play("wrong"); this.say(err, true); return; }
      const salt = pin.get_text() ? GLib.uuid_string_random() : "";
      const sv = keepGuest && !this.user ? this.guestSave : NS.newSave(); sv.title = pk.title;
      this.store.users[n] = { salt: salt, hash: salt ? hashPin(pin.get_text(), salt) : "", settings: fillSettings({}), save: sv };
      this.audio.play("wand"); this.useProfile(n, true);
    });
    this.page("newplayer", "Get your fairy tale name", [this.label("Every visitor to the kingdom has a fairy tale name. Choose a title, your birth month and your favorite color."), ...pk.widgets, pb, pb2, make, this.button("_Back", () => this.signInPage())], pk.first);
    this.say("Let's find your fairy tale name! Choose a title, your birth month and your favorite color. Your name right now is " + pk.name() + ". A password is only needed if you want one. Then press Make my player.", true);
  }
  renameTo(n) {
    if (!this.user || n === this.user) return true;
    if (this.nameTaken(n, this.user)) { this.audio.play("wrong"); this.say("There is already a player called " + n + ".", true); return false; }
    this.store.users[n] = this.store.users[this.user]; delete this.store.users[this.user]; this.store.last = n; this.user = n; saveStore(this.store); return true;
  }
  changeNamePage() {
    const pk = this.namePicker();
    const ok = this.button("_Use this name", () => { if (this.renameTo(pk.name())) { this.save().title = pk.title; this.persist(); this.audio.play("wand"); this.accountPage("Your fairy tale name is now " + this.user + "."); } });
    this.page("rename", "Change my fairy tale name", [this.label("You are " + this.user + "."), ...pk.widgets, ok, this.button("_Back", () => this.accountPage())], pk.first);
    this.say("Change your fairy tale name. Choose a title, birth month and color, or press Surprise me. Then press Use this name.", true);
  }
  useProfile(name, fresh) {
    this.user = name; this.signedIn = true;
    if (name) { const u = this.store.users[name]; u.settings = fillSettings(u.settings); u.save = NS.fixSave(u.save); this.settings = u.settings; this.store.last = name; saveStore(this.store); }
    else { this.settings = fillSettings({}); this.guestSave = NS.newSave(); }
    this.audio.settings = this.settings; this.audio.refreshMusic(); this.applyStyle(); this.audio.play("hello");
    this.homePage(name ? (fresh ? "Welcome to the kingdom, " + name + "!" : "Welcome back, " + name + "!") : "Hello, guest! Your progress won't be saved.");
  }
  // ---- home and levels
  homePage(greet) {
    this.audio.music("title");
    const sv = this.save(); NS.dailyGoals(sv); this.persist();
    const games = NS.GAMES.map(g => this.plain(NS.gameButtonText(sv, g), () => this.levelsPage(g.id), g.about));
    this.page("home", (this.user ? this.user + "'s " : "") + "Fairy Tale Kingdom", [this.label(NS.homeText(sv), "big"), ...games,
      this.button("_Daily goals", () => this.goalsPage()), this.button("_Achievements", () => this.achievementsPage()), this.button("Meet the _characters", () => this.charactersPage()), this.button("My _kingdom: progress", () => this.statsPage()),
      this.button("Sign _in and save progress", () => this.accountPage()), this.button("Se_ttings", () => this.settingsPage()), this.button("_Help", () => this.helpPage(() => this.homePage())),
      this.button(this.user ? "Sign _out" : "Sign in", () => this.signInPage()), this.button("_Quit", () => this.quit())], games[0]);
    this.say((greet ? greet + " " : "") + NS.homeText(sv) + " Choose a game. There are seven games with 150 levels each.", true);
  }
  levelsPage(gid) {
    const G = NS.GAME[gid]; this.audio.music(G.music); this.lastGame = gid;
    const sv = this.save(), g = sv.games[gid], go = this.button("_Play level " + g.unlocked, () => this.startGame(gid, g.unlocked), G.about);
    const groups = []; for (let f = 1; f <= NS.LEVELS; f += 10) groups.push(this.plain(NS.groupText(sv, gid, f), () => this.groupPage(gid, f)));
    this.page("levels", G.name, [this.label(G.about), this.label(NS.levelsDone(sv, gid) + " of 150 levels done, " + NS.gameStars(sv, gid) + " stars.", "big"), go, ...groups, this.button("_Back", () => this.homePage())], go);
    this.say(G.name + ". " + G.about + " Next is level " + g.unlocked + ". Press Play, or choose a level.", true);
  }
  groupPage(gid, first) {
    const sv = this.save(), items = [], last = Math.min(NS.LEVELS, first + 9);
    for (let L = first; L <= last; L++) items.push(this.plain(NS.levelText(sv, gid, L), () => { if (L > sv.games[gid].unlocked) { this.audio.play("bump"); this.say("Level " + L + " is locked. Finish level " + sv.games[gid].unlocked + " first.", true); } else this.startGame(gid, L); }));
    this.page("group", NS.GAME[gid].name + ": levels " + first + " to " + last, items.concat([this.button("_Back", () => this.levelsPage(gid))]), items[0]);
    this.say("Levels " + first + " to " + last + ". Choose a level.", true);
  }
  // ---- playing a level
  startGame(gid, level) {
    this.stopRound();
    const R = NS.startRound(gid, level, { save: this.save(), difficulty: this.settings.difficulty, sayLanes: this.settings.sayLanes, rng: NS.makeRng((Date.now() ^ (Math.random() * 1e9)) >>> 0) });
    this.lastGame = gid;
    const da = new Gtk.DrawingArea({ height_request: 300, hexpand: true });
    da.connect("draw", (_w, cr) => { if (this.R === R && this.settings.pictures) NS.drawRound(R, cairoPen(cr), da.get_allocated_width(), da.get_allocated_height(), this.settings.contrast); cr.$dispose(); return false; });
    this.promptLabel = this.label(R.prompt, "big"); this.promptLabel.set_selectable(true); this.promptLabel.set_can_focus(false);
    this.grid = new Gtk.Grid({ row_spacing: 8, column_spacing: 8, column_homogeneous: true });
    const row = new Gtk.Box({ spacing: 8 });
    row.pack_start(this.button("_Repeat", () => this.act("repeat"), R.letters ? "F5" : "Key R or F5"), false, false, 0);
    if (R.hint) row.pack_start(this.button("Hin_t", () => this.act("hint"), "F6"), false, false, 0);
    row.pack_start(this.button("_Back to the levels", () => this.leaveRound(), "Escape"), false, false, 0);
    this.page("play", R.title, [this.settings.pictures ? da : null, this.promptLabel, this.grid, row]);
    this.R = R; this.area = da; this.btns = []; this.shownVer = -1; this.ending = false;
    this.audio.music(null);
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 600, () => { if (this.R === R) this.audio.music(NS.GAME[gid].music); return false; });
    this.draw(true); this.run(NS.roundStart(R));
    this.last = GLib.get_monotonic_time();
    if (!this.timer) this.timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, () => this.tick());
  }
  tick() {
    if (!this.R) { this.timer = 0; return false; }
    const now = GLib.get_monotonic_time(), dt = Math.min(0.2, (now - this.last) / 1e6); this.last = now;
    this.run(NS.roundTick(this.R, dt)); this.draw();
    return true;
  }
  act(a) { if (!this.R) return; this.run(NS.roundKey(this.R, a)); this.draw(); }
  press(id) { if (!this.R) return; this.run(NS.roundPress(this.R, id)); this.draw(); }
  run(evs) { for (const e of evs) { if (e.sound) this.audio.play(e.sound, e.pan); if (e.say) this.say(e.say, e.urgent); } }
  draw(first) {
    const R = this.R; if (!R) return;
    if (this.promptLabel.get_text() !== R.prompt) this.promptLabel.set_text(R.prompt);
    if (R.ver !== this.shownVer) {
      this.shownVer = R.ver;
      const focused = this.btns.indexOf(this.win.get_focus());
      if (this.btns.length === R.buttons.length && this.btnCols === R.cols) R.buttons.forEach((b, i) => { const w = this.btns[i]; w.set_label(b.label); this.name(w, b.label); w._id = b.id; });
      else {
        for (const w of this.btns) this.grid.remove(w);
        this.btnCols = R.cols;
        this.btns = R.buttons.map((b, i) => {
          const w = new Gtk.Button({ label: b.label, hexpand: true, height_request: 60 }); w._id = b.id; this.name(w, b.label);
          w.connect("clicked", () => this.press(w._id));
          this.grid.attach(w, i % R.cols, Math.floor(i / R.cols), 1, 1); return w;
        });
        this.grid.show_all();
        if (this.btns.length && (first || focused >= 0)) { this.quiet = true; this.btns[0].grab_focus(); this.quiet = false; }
      }
    }
    if (this.area) this.area.queue_draw();
    if (R.over && !this.ending) {
      this.ending = true; this.persist();
      GLib.timeout_add(GLib.PRIORITY_DEFAULT, R.game === "whoami" ? 900 : 1800, () => { if (this.R === R) this.resultPage(R); return false; });
    }
  }
  stopRound() { this.R = null; }
  leaveRound() { const R = this.R; this.stopRound(); if (R && !R.over) this.say("Level stopped.", true); this.levelsPage(R ? R.game : (this.lastGame || "match")); }
  resultPage(R) {
    this.audio.music("celebrate");
    if (R.result && R.result.newAchievements.length) this.audio.play("trophy"); else if (R.result && R.result.goalsDone.length) this.audio.play("gem");
    const text = NS.resultText(R), items = [this.label(text, "big")];
    let first = null;
    if (R.passed && R.level < NS.LEVELS) { first = this.button("_Next level: " + (R.level + 1), () => this.startGame(R.game, R.level + 1)); items.push(first); }
    const again = this.button(R.passed ? "Play level " + R.level + " _again" : "_Try level " + R.level + " again", () => this.startGame(R.game, R.level)); items.push(again);
    if (R.fairyName && this.user && R.fairyName !== this.user) items.push(this.plain("Make " + R.fairyName + " my fairy tale name", () => { if (this.renameTo(R.fairyName)) { this.audio.play("wand"); this.homePage("Your fairy tale name is now " + this.user + "!"); } }));
    items.push(this.button("_Choose a level", () => this.levelsPage(R.game)), this.button("_Home", () => this.homePage()));
    this.page("result", R.passed ? "Level " + R.level + " complete!" : "Level " + R.level + ": try again", items, first || again);
    this.say(text + (this.user ? " Saved." : ""), true);
  }
  // ---- goals, achievements, characters, progress
  goalsPage() {
    const sv = this.save(), d = NS.dailyGoals(sv), back = this.button("_Back", () => this.homePage());
    const lines = d.goals.map((g, i) => this.label((i + 1) + ". " + g.text + ": " + (g.done ? "done!" : Math.min(g.have, g.target) + " of " + g.target)));
    this.page("goals", "Daily goals", [this.label("New goals every day. Each one gives 10 magic gems; all three give 20 more.", "big"), ...lines,
      this.label("Magic gems: " + sv.gems + ". Streak: " + NS.plural(sv.streak, "day") + ". Best streak: " + NS.plural(sv.bestStreak, "day") + "."), back], back);
    this.say("Daily goals. " + NS.goalsText(sv) + " You have " + sv.gems + " magic gems.", true);
  }
  achievementsPage() {
    const sv = this.save(), got = NS.ACHIEVEMENTS.filter(a => sv.achievements.indexOf(a.id) >= 0), not = NS.ACHIEVEMENTS.filter(a => sv.achievements.indexOf(a.id) < 0);
    const items = got.map(a => this.plain(a.name + ", earned", () => this.say(a.name + ": " + a.about + ". Earned!", true), a.about)).concat(not.map(a => this.plain(a.name + ", not yet", () => this.say(a.name + ": " + a.about + ".", true), a.about)));
    this.page("achievements", "Achievements", [this.label(got.length + " of " + NS.ACHIEVEMENTS.length + " earned.", "big"), ...items, this.button("_Back", () => this.homePage())], items[0]);
    this.say("Achievements. You have " + got.length + " of " + NS.ACHIEVEMENTS.length + ". Choose one to hear how to earn it.", true);
  }
  charactersPage() {
    this.audio.music("dream");
    const sv = this.save(), ids = Object.keys(NS.STORIES);
    const items = ids.map(id => this.plain(NS.STORIES[id][0], () => this.storyPage(id), NS.CHARACTERS.filter(c => c.story === id).length + " characters"));
    this.page("characters", "Meet the characters", [this.label(NS.CHARACTERS.length + " characters from " + ids.length + " fairy tales. You have met " + sv.met.length + " in the games."), ...items, this.button("_Back", () => this.homePage())], items[0]);
    this.say("Meet the characters. Choose a story to hear about its characters.", true);
  }
  storyPage(id) {
    const sv = this.save(), cs = NS.CHARACTERS.filter(c => c.story === id), back = this.button("_Back", () => this.charactersPage());
    const lines = cs.map(c => { const l = this.label(NS.cap(c.name) + (sv.met.indexOf(c.id) >= 0 ? " (met)" : "") + ": " + NS.cap(c.does) + "." + (c.item ? " Has " + c.item + "." : "")); l.set_selectable(true); return l; });
    this.page("story", NS.STORIES[id][0], [this.label("From " + NS.STORIES[id][1] + ".", "big"), ...lines, back], back);
    this.say(NS.storyText(id), true);
  }
  statsPage() {
    const lines = NS.statsLines(this.save()), back = this.button("_Back", () => this.homePage());
    this.page("stats", "My kingdom", lines.map(l => this.label(l)).concat([back]), back);
    this.say(lines.join(" "), true);
  }
  accountPage(note) {
    const items = []; let text;
    if (this.user) {
      text = "You are signed in as " + this.user + ". Your progress saves by itself after every level.";
      items.push(this.label(text), this.button("_Save now", () => { saveStore(this.store); this.audio.play("gem"); this.say("Saved! Your kingdom is safe.", true); }),
        this.button("Change my fairy tale _name", () => this.changeNamePage()), this.button("_Change my password", () => this.passwordPage()), this.button("S_witch player", () => this.signInPage()), this.button("Make a _new player", () => this.newPlayerPage()));
    } else {
      text = "You are playing as a guest, so nothing is saved yet. Make a player to get your fairy tale name and keep your progress.";
      items.push(this.label(text), this.button("_Make a player and keep my progress", () => this.newPlayerPage(true)), this.button("Sign _in", () => this.signInPage()));
    }
    items.push(this.button("_Back", () => this.homePage()));
    this.page("account", "Sign in and save progress", items, items[1]);
    this.say((note ? note + " " : "") + "Sign in and save progress. " + text, true);
  }
  passwordPage() {
    const u = this.store.users[this.user];
    const [ob, old] = this.entry("_Old password:", true), [pb, pin] = this.entry("_New password (empty for none):", true), [pb2, pin2] = this.entry("_Type the new password again:", true);
    const ok = this.button("C_hange password", () => {
      if (u.salt && hashPin(old.get_text(), u.salt) !== u.hash) { this.audio.play("wrong"); this.say("The old password is not right.", true); return; }
      if (pin.get_text() !== pin2.get_text()) { this.audio.play("wrong"); this.say("The two new passwords are not the same.", true); return; }
      u.salt = pin.get_text() ? GLib.uuid_string_random() : ""; u.hash = u.salt ? hashPin(pin.get_text(), u.salt) : "";
      saveStore(this.store); this.accountPage(u.salt ? "Your new password is saved." : "Your password is removed.");
    });
    this.page("password2", "Change my password", (u.salt ? [ob] : []).concat([pb, pb2, ok, this.button("_Back", () => this.accountPage())]), u.salt ? old : pin);
    this.say("Change your password. " + (u.salt ? "Type your old password first." : "Type a new password, twice."), true);
  }
  settingsPage() {
    const st = this.settings;
    const check = (label, key, after) => { const c = Gtk.CheckButton.new_with_mnemonic(label); c.set_active(!!st[key]); this.name(c, label.replace(/_/g, "")); c.connect("toggled", () => { st[key] = c.get_active(); this.persist(); if (after) after(); this.audio.play("click"); }); return c; };
    const scale = (label, key, lo, hi, after) => { const box = new Gtk.Box({ spacing: 8 }), sc = Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL, lo, hi, 5); sc.set_value(st[key]); sc.set_hexpand(true);
      const l = Gtk.Label.new_with_mnemonic(label); l.set_mnemonic_widget(sc); this.name(sc, label.replace(/_/g, "").replace(/:$/, ""));
      sc.connect("value-changed", () => { st[key] = Math.round(sc.get_value()); this.persist(); if (after) after(); }); box.pack_start(l, false, false, 0); box.pack_start(sc, true, true, 0); return box; };
    const names = Object.keys(NS.DIFFICULTY);
    const [dbox, combo] = this.combo("Game _speed for Golden Egg Catch and Magic Bell Melody:", names.map(n => n + (n === "Easy" ? ", slower, great for young kids" : n === "Hard" ? ", faster" : "")), names.indexOf(st.difficulty), v => { st.difficulty = names[v]; this.persist(); this.say("Speed: " + st.difficulty + ".", true); });
    this.page("settings", "Settings", [dbox, check("Say _where each egg falls (left, middle, right)", "sayLanes"),
      check("_Voice", "speech"), check("Read _buttons aloud as I move", "speakMenus"), scale("Voice s_peed:", "rate", 90, 300),
      check("Sound _effects", "sounds"), scale("Effects _volume:", "effectsVolume", 0, 100), check("_Music", "music", () => this.audio.refreshMusic()), scale("M_usic volume:", "musicVolume", 0, 100, () => this.audio.musicVolume()),
      check("Show p_ictures", "pictures"), check("_Large text", "large", () => this.applyStyle()), check("_High contrast", "contrast", () => this.applyStyle()),
      this.label(this.user ? "Settings are saved for " + this.user + "." : "You are a guest: settings are not saved."), this.button("_Back", () => this.homePage())], combo);
    this.say("Settings. Game speed, voice, sounds, music, pictures and text size. Press Escape when you are done.", true);
  }
  helpPage(back) {
    this.helpBack = back;
    const b = this.button("_Back", back), l = this.label(NS.HELP_TEXT); l.set_selectable(true);
    this.page("help", "Help", [l, b], b);
    this.say("Help. Use the arrow keys to read it. Press Escape to go back. " + NS.HELP_TEXT.split("\n\n")[1], true);
  }
  // ---- keys
  keyName(ev) { return Gdk.keyval_name(ev.get_keyval()[1]) || ""; }
  onKey(ev) {
    const name = this.keyName(ev), st = this.settings;
    if (name === "F1") { if (this.pageId !== "help") this.helpPage(this.signedIn ? () => this.homePage() : () => this.signInPage()); return true; }
    if (name === "F2") { st.speech = !st.speech; this.persist(); if (!st.speech) this.speaker.stop(); this.speaker.say(st.speech ? "Voice on." : "Voice off.", true, st.rate); return true; }
    if (name === "F3") { st.sounds = !st.sounds; this.persist(); this.say(st.sounds ? "Sound effects on." : "Sound effects off.", true); return true; }
    if (name === "F4") { st.music = !st.music; this.persist(); this.audio.refreshMusic(); this.say(st.music ? "Music on." : "Music off.", true); return true; }
    if (name === "Escape") {
      this.speaker.stop(); const id = this.pageId;
      if (id === "play") this.leaveRound();
      else if (id === "help") this.helpBack();
      else if (id === "password" || id === "newplayer") this.signInPage();
      else if (id === "password2" || id === "rename") this.accountPage();
      else if (id === "group" || id === "result") this.levelsPage(this.lastGame || "match");
      else if (id === "story") this.charactersPage();
      else if (id !== "signin" && id !== "home") this.homePage();
      return true;
    }
    if (this.win.get_focus() instanceof Gtk.Entry) return false;
    if (this.pageId === "play" && this.R) {
      if (ev.get_state()[1] & (Gdk.ModifierType.CONTROL_MASK | Gdk.ModifierType.MOD1_MASK)) return false;
      const R = this.R; let a = null;
      if (name === "F5") a = "repeat"; else if (name === "F6") a = "hint";
      else if (R.game === "eggs" && (name === "Left" || name === "Right")) a = name.toLowerCase();
      else if (/^(KP_)?[1-9]$/.test(name)) a = name.slice(-1);
      else if (/^[a-zA-Z]$/.test(name)) { const k = name.toLowerCase(); a = R.letters ? k : k === "r" ? "repeat" : k === "h" ? "hint" : null; }
      if (a) { this.act(a); return true; }
    }
    return false;
  }
  quit() { this.stopRound(); this.audio.stopAll(); this.speaker.close(); this.persist(); this.win.destroy(); }
}

// A check for tests: open every page on a hidden screen, play a little, then quit.
function selfTest(w) {
  w.useProfile(null);
  for (const g of NS.GAMES) { w.levelsPage(g.id); w.groupPage(g.id, 141); w.startGame(g.id, 1); for (let i = 0; i < 40; i++) w.tick(); w.act("repeat"); w.act("1"); w.act("left"); w.act("a"); w.act("hint"); }
  const R = w.R; w.startGame("trivia", 1); const T = w.R; while (!T.over) { const q = T.qs[T.qi]; w.press(String(q.choices.indexOf(q.a))); }
  w.resultPage(T); if (w.save().games.trivia.unlocked !== 2) throw new Error("trivia did not unlock level 2");
  w.goalsPage(); w.achievementsPage(); w.charactersPage(); w.storyPage("cinderella"); w.statsPage(); w.accountPage(); w.settingsPage(); w.helpPage(() => {}); w.signInPage(); w.newPlayerPage();
  print("SELFTEST OK " + NS.GAMES.length + " games " + NS.CHARACTERS.length + " characters" + (R ? "" : ""));
  w.quit();
}
const app = new Gtk.Application({ application_id: APP_ID, flags: Gio.ApplicationFlags.FLAGS_NONE });
let main = null;
app.connect("activate", () => {
  if (main) { main.win.present(); return; }
  main = new Win(app);
  if (GLib.getenv("SONA_FTK_SELFTEST")) GLib.timeout_add(GLib.PRIORITY_DEFAULT, 500, () => { selfTest(main); return false; });
});
app.run([System.programInvocationName].concat(ARGV));
