/* W9K Worlds/W9K Classes – virtuelles Netz im Browser-Tab (java.net.Socket/ServerSocket, java.io-Textströme).
 *
 * Ein Browser kann keine TCP-Verbindungen öffnen. Stattdessen verbindet WG.net Sockets innerhalb derselben Seite:
 *  - Rechner: localhost / 127.0.0.1 (Loopback) und die eigene Adresse 10.0.0.1 – beides ist „dieser Rechner“.
 *  - ServerSocket(port) belegt einen Port (BindException, wenn belegt); new Socket(host, port) verbindet sofort
 *    (ConnectException, wenn dort niemand lauscht); accept() und readLine() warten über rt.Block (threads.js).
 *  - Daten laufen zeilenweise durch eine Röhre (Pipe) zum Gegenüber; PrintWriter puffert wie in Java bis flush()
 *    (autoFlush bei println) – ein vergessenes flush() bleibt also auch hier ein Fehler.
 *  - Jede Verbindung und jede Zeile wird als Ereignis gemeldet (WG.net.onEvent) – Grundlage für den Netzwerkmonitor.
 * „VM zurücksetzen“, Neu übersetzen und „Threads beenden“ schließen alle Sockets (WG.net.reset). */
(function () {
  'use strict';
  const rt = WG.rt;
  const now = () => performance.now();

  // ---------------------------------------------------------------- Ausnahmen
  function exc(name, sup, pkg) { const c = class extends sup { }; Object.defineProperty(c, 'name', { value: name }); c.$javaName = name; c.$javaPkg = pkg; rt[name] = c; return c; }
  exc('SocketException', rt.IOException, 'java.net'); exc('ConnectException', rt.SocketException, 'java.net'); exc('BindException', rt.SocketException, 'java.net');
  exc('UnknownHostException', rt.IOException, 'java.net'); exc('SocketTimeoutException', rt.IOException, 'java.net'); exc('EOFException', rt.IOException, 'java.io');

  const LOOPBACK = '127.0.0.1', OWN = '10.0.0.1', HOSTNAME = 'webbluej';
  const net = {
    OWN_ADDRESS: OWN, ports: new Map(), sockets: new Set(), nextEphemeral: 49152, nextConn: 1,
    events: [], onEvent: null,
    /** Hostnamen auflösen: nur dieser Rechner ist im Browser-Netz erreichbar */
    resolve(host) {
      const h = String(host === null || host === undefined ? 'localhost' : host).trim().toLowerCase();
      if (h === '' || h === 'localhost' || h === '::1' || h === '0.0.0.0' || /^127\.\d+\.\d+\.\d+$/.test(h)) return LOOPBACK;
      if (h === OWN || h === HOSTNAME) return OWN;
      if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) throw new rt.ConnectException(`No route to host – den Rechner ${host} gibt es im Browser-Netz nicht (erreichbar: localhost, 127.0.0.1, ${OWN})`);
      throw new rt.UnknownHostException(`${host} – im Browser-Netz gibt es nur localhost, 127.0.0.1 und ${OWN}`);
    },
    event(type, info) {
      const e = Object.assign({ type, t: now() }, info);
      this.events.push(e); if (this.events.length > 5000) this.events.splice(0, this.events.length - 4000);
      if (this.onEvent) { try { this.onEvent(e); } catch (err) { console.warn(err); } }
    },
    /** alles schließen (neue „VM“) */
    reset() {
      for (const s of [...this.sockets]) { s.$closed = true; s.$in.eof = true; }
      for (const ss of this.ports.values()) ss.$closed = true;
      this.sockets.clear(); this.ports.clear(); this.nextEphemeral = 49152; this.nextConn = 1;
      this.event('reset', {});
    },
    wake() { if (rt.$sched) rt.$sched.kick(true); },
  };
  WG.net = net;

  // ---------------------------------------------------------------- Röhre (eine Richtung einer Verbindung)
  class Pipe {
    constructor() { this.lines = []; this.head = 0; this.partial = ''; this.eof = false; }
    write(s) {
      if (!s) return;
      const parts = (this.partial + s).split('\n');
      this.partial = parts.pop();
      for (const p of parts) this.lines.push(p);
    }
    hasLine() { return this.head < this.lines.length; }
    takeLine() { const l = this.lines[this.head++]; if (this.head > 1024 && this.head * 2 > this.lines.length) { this.lines = this.lines.slice(this.head); this.head = 0; } return l; }
    hasChar() { return this.hasLine() || this.partial.length > 0; }
    takeChar() {
      if (this.hasLine()) { const l = this.lines[this.head]; if (!l.length) { this.takeLine(); return 10; } this.lines[this.head] = l.slice(1); return l.charCodeAt(0); }
      const c = this.partial.charCodeAt(0); this.partial = this.partial.slice(1); return c;
    }
    pending() { return this.lines.length - this.head; }
  }

  // ---------------------------------------------------------------- InetAddress
  class InetAddress extends rt.JObject {
    constructor(ip, name) { super(); this.$ip = ip; this.$name = name; }
    getHostAddress() { return this.$ip; }
    getHostName() { return this.$name || this.$ip; }
    isLoopbackAddress() { return this.$ip === LOOPBACK; }
    toString() { return (this.$name || '') + '/' + this.$ip; }
    equals(o) { return o instanceof InetAddress && o.$ip === this.$ip; }
    hashCode() { return this.$ip.split('.').reduce((a, b) => (a * 31 + +b) | 0, 0); }
    static getByName(h) { const ip = net.resolve(h); return new InetAddress(ip, /^\d/.test(String(h)) ? null : String(h)); }
    static getLocalHost() { return new InetAddress(OWN, HOSTNAME); }
    static getLoopbackAddress() { return new InetAddress(LOOPBACK, 'localhost'); }
  }
  InetAddress.$javaName = 'InetAddress'; InetAddress.$javaPkg = 'java.net';

  // ---------------------------------------------------------------- Ströme
  class InputStream extends rt.JObject { read() { return -1; } available() { return 0; } close() { } $readLine() { return null; } }
  InputStream.$javaName = 'InputStream'; InputStream.$javaPkg = 'java.io';
  class OutputStream extends rt.JObject { write(b) { this.$write(String.fromCharCode(b & 0xFF)); } $write(s) { } flush() { } close() { } }
  OutputStream.$javaName = 'OutputStream'; OutputStream.$javaPkg = 'java.io';
  // System.in als InputStream (BufferedReader(new InputStreamReader(System.in)).readLine() fragt per Eingabedialog)
  class ConsoleIn extends InputStream {
    $readLine() { const r = rt.$syncInput('Eingabe (System.in):'); return r; }
    read() { const r = rt.$syncInput('Eingabe (ein Zeichen):'); return r ? r.charCodeAt(0) : -1; }
  }
  const consoleIn = new ConsoleIn();
  rt.System.in = consoleIn; rt.InputStream = InputStream;

  class SocketInputStream extends InputStream {
    constructor(sock) { super(); this.$sock = sock; }
    $wait(ready, take, label) {
      const s = this.$sock;
      const check = () => { if (s.$closed) throw new rt.SocketException('Socket closed'); };
      check();
      if (ready()) return take();
      const deadline = s.$timeout > 0 ? now() + s.$timeout : 0;
      return new rt.Block(() => s.$closed || ready() || (deadline && now() >= deadline),
        () => { check(); if (ready()) return take(); throw new rt.SocketTimeoutException('Read timed out'); }, label);
    }
    $readLine() {
      const p = this.$sock.$in;
      return this.$wait(() => p.hasLine() || p.eof, () => {
        if (p.hasLine()) { let l = p.takeLine(); if (l.endsWith('\r')) l = l.slice(0, -1); return l; }
        if (p.partial) { const l = p.partial; p.partial = ''; return l; }
        return null;
      }, 'readLine()');
    }
    read() { const p = this.$sock.$in; return this.$wait(() => p.hasChar() || p.eof, () => p.hasChar() ? p.takeChar() & 0xFF : -1, 'read()'); }
    available() { const p = this.$sock.$in; return p.partial.length + p.pending(); }
    close() { this.$sock.close(); }
  }
  class SocketOutputStream extends OutputStream {
    constructor(sock) { super(); this.$sock = sock; }
    $write(s) { this.$sock.$send(s); }
    close() { this.$sock.close(); }
  }

  // Reader / Writer
  class Reader extends rt.JObject { read() { return -1; } ready() { return false; } close() { } $readLine() { return null; } }
  Reader.$javaName = 'Reader'; Reader.$javaPkg = 'java.io';
  class InputStreamReader extends Reader {
    constructor(src) { super(); if (src === null || src === undefined) throw new rt.NullPointerException(); this.$src = src; }
    read() { return this.$src.read(); }
    ready() { return this.$src.available ? this.$src.available() > 0 : false; }
    close() { this.$src.close(); }
    $readLine() { return this.$src.$readLine(); }
  }
  InputStreamReader.$javaName = 'InputStreamReader'; InputStreamReader.$javaPkg = 'java.io';
  class BufferedReader extends Reader {
    constructor(r) { super(); if (r === null || r === undefined) throw new rt.NullPointerException(); this.$r = r; }
    readLine() { return this.$r.$readLine(); }
    $readLine() { return this.$r.$readLine(); }
    read() { return this.$r.read(); }
    ready() { return this.$r.ready(); }
    close() { this.$r.close(); }
  }
  BufferedReader.$javaName = 'BufferedReader'; BufferedReader.$javaPkg = 'java.io';

  class Writer extends rt.JObject {
    constructor() { super(); this.$buf = ''; this.$err = false; }
    write(x) { this.$buf += typeof x === 'number' ? String.fromCharCode(x) : rt.$str(x); }
    flush() { const b = this.$buf; this.$buf = ''; if (b) this.$out(b); }
    $out(s) { }
    close() { this.flush(); }
  }
  Writer.$javaName = 'Writer'; Writer.$javaPkg = 'java.io';
  /** schreibt in einen OutputStream, einen anderen Writer oder System.out */
  function sinkOf(target) {
    if (target instanceof rt.PrintStream) return { out: s => target.print(s), close: () => target.flush() };
    if (target instanceof OutputStream) return { out: s => target.$write(s), close: () => target.close() };
    if (target instanceof Writer) return { out: s => { target.write(s); }, flush: () => target.flush(), close: () => target.close() };
    if (target === null || target === undefined) throw new rt.NullPointerException();
    return { out: () => { }, close: () => { } };
  }
  class OutputStreamWriter extends Writer {
    constructor(target) { super(); this.$sink = sinkOf(target); }
    $out(s) { this.$sink.out(s); }
    flush() { super.flush(); this.$sink.flush && this.$sink.flush(); }
    close() { this.flush(); this.$sink.close(); }
  }
  OutputStreamWriter.$javaName = 'OutputStreamWriter'; OutputStreamWriter.$javaPkg = 'java.io';
  class BufferedWriter extends OutputStreamWriter { newLine() { this.write('\n'); } }
  BufferedWriter.$javaName = 'BufferedWriter'; BufferedWriter.$javaPkg = 'java.io';
  class PrintWriter extends OutputStreamWriter {
    constructor(target, autoFlush) { super(target); this.$auto = !!autoFlush; }
    print(s) { this.write(s); }
    println(s) { this.write(s + '\n'); if (this.$auto) this.flush(); }
    printf(fmt, args) { this.write(rt.$format(fmt, args)); if (this.$auto) this.flush(); return this; }
    $out(s) { try { this.$sink.out(s); } catch (e) { if (e instanceof rt.IOException) this.$err = true; else throw e; } }
    checkError() { this.flush(); return this.$err; }
  }
  PrintWriter.$javaName = 'PrintWriter'; PrintWriter.$javaPkg = 'java.io';

  // ---------------------------------------------------------------- Socket / ServerSocket
  class Socket extends rt.JObject {
    constructor(host, port) {
      super();
      this.$closed = false; this.$connected = false; this.$timeout = 0; this.$in = new Pipe(); this.$peer = null; this.$outShut = false;
      this.$localPort = 0; this.$remotePort = 0; this.$remoteIp = null; this.$localIp = LOOPBACK; this.$conn = 0;
      this.$is = new SocketInputStream(this); this.$os = new SocketOutputStream(this);
      if (host !== undefined) this.$connect(host instanceof InetAddress ? host.$ip : host, port);
    }
    $connect(host, port) {
      if (!(port >= 0 && port <= 65535)) throw new rt.IllegalArgumentException('port out of range:' + port);
      const ip = net.resolve(host);
      const ss = net.ports.get(port);
      if (!ss || ss.$closed) { net.event('refused', { to: ip + ':' + port }); throw new rt.ConnectException(`Connection refused – auf ${host}:${port} lauscht kein Server (zuerst den Server starten)`); }
      if (ss.$queue.length >= ss.$backlog) throw new rt.ConnectException('Connection refused – Warteschlange des Servers voll');
      const srv = new Socket();
      const local = net.nextEphemeral++; if (net.nextEphemeral > 65535) net.nextEphemeral = 49152;
      this.$peer = srv; srv.$peer = this;
      this.$remoteIp = ip; this.$remotePort = port; this.$localPort = local; this.$localIp = ip;
      srv.$remoteIp = ip; srv.$remotePort = local; srv.$localPort = port; srv.$localIp = ip;
      this.$connected = srv.$connected = true;
      this.$conn = srv.$conn = net.nextConn++;
      net.sockets.add(this); net.sockets.add(srv);
      ss.$queue.push(srv);
      net.event('connect', { conn: this.$conn, client: ip + ':' + local, server: ip + ':' + port });
      net.wake();
    }
    $send(s) {
      if (this.$closed || this.$outShut) throw new rt.SocketException('Socket closed');
      const p = this.$peer;
      if (!p || p.$closed) { net.event('lost', { conn: this.$conn, from: this.$name(), text: s }); return; } // Gegenüber weg: Daten gehen verloren (PrintWriter merkt es nicht)
      p.$in.write(s);
      net.event('data', { conn: this.$conn, from: this.$name(), to: p.$name(), text: s });
      net.wake();
    }
    $name() { return this.$localIp + ':' + this.$localPort; }
    getInputStream() { if (this.$closed) throw new rt.SocketException('Socket is closed'); return this.$is; }
    getOutputStream() { if (this.$closed) throw new rt.SocketException('Socket is closed'); return this.$os; }
    close() {
      if (this.$closed) return;
      this.$closed = true; net.sockets.delete(this);
      if (this.$peer) this.$peer.$in.eof = true;
      net.event('close', { conn: this.$conn, by: this.$name() });
      net.wake();
    }
    shutdownOutput() { this.$outShut = true; if (this.$peer) this.$peer.$in.eof = true; net.wake(); }
    shutdownInput() { this.$in.eof = true; this.$in.lines = []; this.$in.head = 0; this.$in.partial = ''; }
    isClosed() { return this.$closed; }
    isConnected() { return this.$connected; }
    getInetAddress() { return this.$connected ? new InetAddress(this.$remoteIp, this.$remoteIp === LOOPBACK ? 'localhost' : null) : null; }
    getPort() { return this.$remotePort; }
    getLocalPort() { return this.$connected ? this.$localPort : -1; }
    getLocalAddress() { return new InetAddress(this.$localIp, null); }
    setSoTimeout(ms) { if (ms < 0) throw new rt.IllegalArgumentException('timeout can\'t be negative'); this.$timeout = ms; }
    getSoTimeout() { return this.$timeout; }
    toString() { return this.$connected ? `Socket[addr=/${this.$remoteIp},port=${this.$remotePort},localport=${this.$localPort}]` : 'Socket[unconnected]'; }
  }
  Socket.$javaName = 'Socket'; Socket.$javaPkg = 'java.net';

  class ServerSocket extends rt.JObject {
    constructor(port, backlog) {
      super();
      if (!(port >= 0 && port <= 65535)) throw new rt.IllegalArgumentException('Port value out of range: ' + port);
      if (port === 0) { do { port = net.nextEphemeral++; } while (net.ports.has(port)); }
      const old = net.ports.get(port);
      if (old && !old.$closed) throw new rt.BindException(`Address already in use – Port ${port} ist schon belegt (läuft der Server schon? sonst „VM zurücksetzen“)`);
      this.$port = port; this.$queue = []; this.$closed = false; this.$timeout = 0; this.$backlog = backlog > 0 ? backlog : 50;
      net.ports.set(port, this);
      net.event('listen', { server: '0.0.0.0:' + port });
    }
    accept() {
      const take = () => { if (this.$closed) throw new rt.SocketException('Socket closed'); return this.$queue.length ? this.$queue.shift() : null; };
      const s = take(); if (s) { net.event('accept', { conn: s.$conn, server: s.$name(), client: s.$remoteIp + ':' + s.$remotePort }); return s; }
      const deadline = this.$timeout > 0 ? now() + this.$timeout : 0;
      return new rt.Block(() => this.$closed || this.$queue.length > 0 || (deadline && now() >= deadline), () => {
        const s2 = take(); if (s2) { net.event('accept', { conn: s2.$conn, server: s2.$name(), client: s2.$remoteIp + ':' + s2.$remotePort }); return s2; }
        throw new rt.SocketTimeoutException('Accept timed out');
      }, 'accept()');
    }
    close() {
      if (this.$closed) return;
      this.$closed = true;
      if (net.ports.get(this.$port) === this) net.ports.delete(this.$port);
      for (const s of this.$queue) { s.$closed = true; if (s.$peer) s.$peer.$in.eof = true; } // nicht angenommene Verbindungen enden
      this.$queue = [];
      net.event('unlisten', { server: '0.0.0.0:' + this.$port });
      net.wake();
    }
    isClosed() { return this.$closed; }
    isBound() { return true; }
    getLocalPort() { return this.$port; }
    getInetAddress() { return new InetAddress('0.0.0.0', null); }
    setSoTimeout(ms) { if (ms < 0) throw new rt.IllegalArgumentException('timeout can\'t be negative'); this.$timeout = ms; }
    getSoTimeout() { return this.$timeout; }
    toString() { return this.$closed ? 'ServerSocket[unbound]' : `ServerSocket[addr=0.0.0.0/0.0.0.0,localport=${this.$port}]`; }
  }
  ServerSocket.$javaName = 'ServerSocket'; ServerSocket.$javaPkg = 'java.net';

  Object.assign(net, { Pipe, InetAddress, InputStream, OutputStream, Reader, InputStreamReader, BufferedReader, Writer, OutputStreamWriter, BufferedWriter, PrintWriter, Socket, ServerSocket });

  // neue „VM“ (Threads beenden, Neu übersetzen, VM zurücksetzen): alle Sockets schließen, Ports frei
  if (rt.$sched) { const kill = rt.$sched.killAll.bind(rt.$sched); rt.$sched.killAll = function () { kill(); net.reset(); }; }
})();
