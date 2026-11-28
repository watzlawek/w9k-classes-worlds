/* W9K Worlds/W9K Classes – Signaturen für java.net (Sockets) und die java.io-Ströme für Text (Bibliotheksmodul „Netzwerk“).
 * Implementierung: core/js/net/net.js (virtuelles Netz im Browser-Tab). Wartende Aufrufe (accept, readLine, read)
 * sind als „blocking“ markiert: der Compiler übersetzt Aufrufer im Thread-Modus als Generatoren (siehe threads.js). */
(function () {
  'use strict';
  const { LIB, cls, markBlocking } = WG.types;
  const N = 'WG.net.';

  // ---------------- java.io: Ströme, Reader/Writer ----------------
  cls('OutputStream', 'Object', { js: N + 'OutputStream', methods: ['void write(int)', 'void flush()', 'void close()'] });
  LIB.InputStream.methods.push(...['int read()', 'int available()', 'void close()'].map(m => { const s = WG.types.parseSig(m); s.jsName = s.name; s.owner = 'InputStream'; s.access = 'public'; return s; }));
  LIB.InputStream.jsRef = N + 'InputStream';
  cls('Reader', 'Object', { js: N + 'Reader', isAbstract: true, methods: ['int read()', 'boolean ready()', 'void close()'] });
  cls('Writer', 'Object', { js: N + 'Writer', isAbstract: true, methods: ['void write(String)', 'void write(int)', 'void flush()', 'void close()'] });
  cls('InputStreamReader', 'Reader', { js: N + 'InputStreamReader', ctors: ['(InputStream)', '(InputStream,String)'] });
  cls('BufferedReader', 'Reader', { js: N + 'BufferedReader', ctors: ['(Reader)', '(Reader,int)'], methods: ['String readLine()'] });
  cls('OutputStreamWriter', 'Writer', { js: N + 'OutputStreamWriter', ctors: ['(OutputStream)', '(OutputStream,String)'] });
  cls('BufferedWriter', 'Writer', { js: N + 'BufferedWriter', ctors: ['(Writer)', '(Writer,int)'], methods: ['void newLine()'] });
  const pw = [];
  for (const [t, conv] of [['String', 'rt.$str($1)'], ['Object', 'rt.$str($1)'], ['int', 'String($1)'], ['long', 'String($1)'], ['double', 'rt.$dstr($1)'], ['float', 'rt.$dstr($1)'], ['boolean', 'String($1)'], ['char', 'String.fromCharCode($1)']]) {
    pw.push(`void println(${t}) => $0.println(${conv})`, `void print(${t}) => $0.print(${conv})`);
  }
  cls('PrintWriter', 'Writer', { js: N + 'PrintWriter', ctors: ['(OutputStream)', '(OutputStream,boolean)', '(Writer)', '(Writer,boolean)', '(PrintStream)', '(PrintStream,boolean)'],
    methods: ['void println() => $0.println("")', ...pw, 'PrintWriter printf(String,Object...) => $0.printf($1,$2)', 'PrintWriter format(String,Object...) => $0.printf($1,$2)', 'boolean checkError()'] });

  // ---------------- java.net ----------------
  cls('InetAddress', 'Object', { js: N + 'InetAddress', methods: ['String getHostAddress()', 'String getHostName()', 'boolean isLoopbackAddress()', 'String toString()', 'boolean equals(Object)',
    'static InetAddress getByName(String) => WG.net.InetAddress.getByName($1)', 'static InetAddress getLocalHost() => WG.net.InetAddress.getLocalHost()', 'static InetAddress getLoopbackAddress() => WG.net.InetAddress.getLoopbackAddress()'] });
  cls('Socket', 'Object', { js: N + 'Socket', ctors: ['(String,int)', '(InetAddress,int)'],
    methods: ['InputStream getInputStream()', 'OutputStream getOutputStream()', 'void close()', 'boolean isClosed()', 'boolean isConnected()', 'InetAddress getInetAddress()', 'int getPort()', 'int getLocalPort()', 'InetAddress getLocalAddress()',
      'void setSoTimeout(int)', 'int getSoTimeout()', 'void setTcpNoDelay(boolean) => undefined', 'void setKeepAlive(boolean) => undefined', 'void shutdownOutput()', 'void shutdownInput()', 'String toString()'] });
  cls('ServerSocket', 'Object', { js: N + 'ServerSocket', ctors: ['(int)', '(int,int)'],
    methods: ['Socket accept()', 'void close()', 'boolean isClosed()', 'boolean isBound()', 'int getLocalPort()', 'InetAddress getInetAddress()', 'void setSoTimeout(int)', 'int getSoTimeout()', 'void setReuseAddress(boolean) => undefined', 'String toString()'] });

  // Ausnahmen (java.net / java.io)
  for (const [n, s] of [['SocketException', 'IOException'], ['ConnectException', 'SocketException'], ['BindException', 'SocketException'], ['UnknownHostException', 'IOException'],
    ['SocketTimeoutException', 'IOException'], ['EOFException', 'IOException']]) {
    cls(n, s, { js: 'rt.' + n, ctors: ['()', '(String)'] });
  }

  markBlocking('ServerSocket', ['accept']);
  markBlocking('BufferedReader', ['readLine']);
  markBlocking('Reader', ['read']);
  markBlocking('InputStream', ['read']);
  // Projekte, die diese Klassen erzeugen, laufen im Thread-Modus (wartende Aufrufe brauchen Generatoren)
  for (const n of ['Socket', 'ServerSocket', 'BufferedReader', 'InputStreamReader']) WG.types.THREAD_TYPES.add(n);

  // nicht mehr „nicht verfügbar“
  if (WG.UNSUPPORTED_LIB_TYPES) for (const n of ['BufferedReader', 'BufferedWriter', 'PrintWriter', 'InputStreamReader', 'Socket', 'ServerSocket', 'InetAddress', 'SocketException', 'UnknownHostException', 'ConnectException', 'SocketTimeoutException']) WG.UNSUPPORTED_LIB_TYPES.delete(n);
})();
