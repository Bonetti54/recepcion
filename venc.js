/* Fechas de vencimiento: interpreta lo tipeado o dictado. Lo usan index.html y prueba-voz.html. */
(function (g) {
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var UNI = { cero: 0, una: 1, un: 1, uno: 1, primero: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
    once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20,
    veintiun: 21, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27,
    veintiocho: 28, veintinueve: 29, treinta: 30 };
  function armar(d, m, a) {
    if (a < 100) a += 2000;
    if (!(m >= 1 && m <= 12) || a < 2020 || a > 2040) return null;
    var fin = new Date(a, m, 0).getDate();
    if (d === 0) d = fin;                              // solo mes y año: vale hasta el último día
    if (!(d >= 1 && d <= fin)) return null;
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return { iso: a + '-' + p(m) + '-' + p(d), texto: p(d) + '/' + p(m) + '/' + a };
  }
  /** Teclado: 6 números = día, mes, año; 4 números = mes y año. */
  function deNumeros(s) {
    if (/^\d{6}$/.test(s)) return +s.slice(0, 2) ? armar(+s.slice(0, 2), +s.slice(2, 4), +s.slice(4)) : null;
    if (/^\d{4}$/.test(s)) return armar(0, +s.slice(0, 2), +s.slice(2));
    return null;
  }
  /** Voz: "quince de marzo del veintisiete", "15/3/27", "marzo 2027"… */
  function deVoz(t, hoy) {
    hoy = hoy || new Date();
    t = String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/setiembre/g, 'septiembre').replace(/(\d)\.(\d{3})/g, '$1$2')
      .replace(/\btreinta y un[oa]?\b/g, '31')
      .replace(/\bdos mil( (\d+|[a-z]+))?/g, function (x, _, r) {
        var n = r === undefined ? 0 : /^\d+$/.test(r) ? +r : UNI[r];
        return n === undefined ? '2000 ' + r : String(2000 + n);
      })
      .replace(/[a-z]+/g, function (w) { return UNI.hasOwnProperty(w) ? String(UNI[w]) : w; });
    var tok = t.match(/\d+|[a-z]+/g) || [], nums = [], mes = 0, antes = 0;
    tok.forEach(function (w) {
      if (/^\d+$/.test(w)) { nums.push(w); return; }
      var i = MESES.indexOf(w);
      if (i >= 0) { mes = i + 1; antes = nums.length; }
    });
    if (mes) {
      var d = antes ? +nums[antes - 1] : 0, a = nums.length > antes ? +nums[antes] : 0;
      if (d > 31) return null;
      if (!a) {                                        // sin año: la próxima vez que caiga esa fecha
        a = hoy.getFullYear();
        var f = armar(d, mes, a);
        if (f && new Date(f.iso + 'T23:59:59') < hoy) a++;
      }
      return armar(d, mes, a);
    }
    if (nums.length === 3) return +nums[0] ? armar(+nums[0], +nums[1], +nums[2]) : null;
    if (nums.length === 2) return armar(0, +nums[0], +nums[1]);
    if (nums.length === 1) return deNumeros(nums[0]);
    return null;
  }
  /** Cantidad dictada: "5 bultos por 12 unidades", "3 cajas", "2 bultos de 24 y 6 sueltas", "48". Devuelve una cuenta ("5×12+6"). */
  var DEC = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
  function deCantidad(t, uxb) {
    t = String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/(treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)( y ([a-z]+|\d))?/g, function (x, d, _, u) {
        var n = u === undefined ? 0 : /^\d$/.test(u) ? +u : UNI[u];
        return n !== undefined && n < 10 ? String(DEC[d] + n) : DEC[d] + (u ? ' y ' + u : '');
      })
      .replace(/\b(son|hay|cantidad|cada un[oa]|de a|en total)\b/g, ' ')
      .replace(/\bcien\b/g, '100')
      .replace(/[a-z]+/g, function (w) { return UNI.hasOwnProperty(w) ? String(UNI[w]) : w; })
      .replace(/(\s|\d)[x×*]\s*(?=\d)/g, '$1 por ').replace(/[.,]+$/, '').replace(/\s+/g, ' ').trim();
    var m = /^(\d{1,4})( (?:bultos?|cajas?|packs?|fardos?))?(?: (?:por|de) (\d{1,4}))?(?: unidad(?:es)?)?(?: (?:y|mas) (\d{1,4})(?: (?:sueltas?|unidad(?:es)?))?)?$/.exec(t);
    if (!m) return null;
    var por = m[3] ? +m[3] : (m[2] ? (uxb > 1 ? uxb : 0) : 1);
    if (!por) return { falta: true };                  // dijo bultos y no se sabe cuántas trae
    return { cuenta: m[1] + (m[2] || m[3] ? '×' + por : '') + (m[4] ? '+' + m[4] : '') };
  }
  /** iPhone con la app en la pantalla de inicio: WebKit no deja usar el dictado desde la página. */
  function reconocedor() {
    var R = g.SpeechRecognition || g.webkitSpeechRecognition;
    if (!R || (g.navigator && g.navigator.standalone)) return null;
    var r = new R();
    r.lang = 'es-AR'; r.interimResults = false; r.maxAlternatives = 3;
    return r;
  }
  /** Escucha una frase. Siempre termina en final(alternativas) o en fallo(mensaje): nunca queda mudo. */
  var activo = null;
  var ERRORES = { 'not-allowed': 'El micrófono está bloqueado. Habilitalo en los permisos del navegador.', 'service-not-allowed': 'El celular no permite dictar acá.',
    'no-speech': 'No escuché nada. Tocá y hablá enseguida.', 'network': 'El dictado necesita internet.', 'audio-capture': 'No encontré el micrófono.' };
  function escuchar(cb) {
    var r = reconocedor();
    if (!r) return cb.fallo('Este celular no permite dictar desde la app. Usá el micrófono del teclado.');
    if (activo) { try { activo.onresult = activo.onerror = activo.onend = null; activo.abort(); } catch (e) {} }
    activo = r;
    var oido = '', listo = false;
    function fin(f, x) { if (listo) return; listo = true; if (activo === r) activo = null; f(x); }
    r.interimResults = true;                            // muestra lo que va oyendo
    r.onresult = function (e) {
      var res = e.results[e.results.length - 1], alts = [];
      for (var i = 0; i < res.length; i++) alts.push(res[i].transcript);
      oido = alts[0];
      if (res.isFinal === false) { if (cb.parcial) cb.parcial(oido); }
      else fin(cb.final, alts);
    };
    r.onerror = function (e) { if (e.error !== 'aborted') fin(cb.fallo, ERRORES[e.error] || 'No se pudo escuchar (' + e.error + ')'); };
    r.onend = function () { if (oido) fin(cb.final, [oido]); else fin(cb.fallo, ERRORES['no-speech']); };
    try { r.start(); } catch (e) { fin(cb.fallo, 'No se pudo abrir el micrófono. Tocá de nuevo.'); }
  }
  /** Marcas que el dictado escribe como palabra común. Agregar acá: [lo que entiende, la marca]. */
  var MARCAS = [[/\b[zs]a(f|ph)ir[ou]s?\b/gi, 'SAPHIRUS']];
  function marcas(texto) { return MARCAS.reduce(function (t, m) { return t.replace(m[0], m[1]); }, String(texto)); }
  function hayVoz() { return !!(g.SpeechRecognition || g.webkitSpeechRecognition) && !(g.navigator && g.navigator.standalone); }
  g.Venc = { marcas: marcas, escuchar: escuchar, deNumeros: deNumeros, deVoz: deVoz, deCantidad: deCantidad, reconocedor: reconocedor, hayVoz: hayVoz };
})(typeof window === 'undefined' ? globalThis : window);
