import { BUTTON_VERSION, MSG } from "./types";

export const CAPTURE_PATH = "/admin/capture";

// Runs on someone else's page, so it is plain old JavaScript in a string: no imports, no
// references to this module, no modern syntax a page's browser mode might reject. Written
// as a string (not a function's toString) so the bundler cannot rename or hoist anything
// it depends on. The JS inside must not contain a template placeholder or a backtick.
const BUTTON_SOURCE = String.raw`(function (APP, VERSION, MSG) {
  var MAX_TABLES = 6;
  var MAX_PAGES = 60;
  var PAUSE_MS = 350;
  var BODY_CAP = 100000;

  // Pages fetched in the background are never laid out, so the browser cannot say where a
  // line break falls. Walking the nodes keeps "VAR<br>VAR: Traded" from running together.
  function text(el) {
    var out = [];
    (function walk(node) {
      for (var c = node.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) out.push(c.nodeValue);
        else if (c.nodeType === 1) {
          var tag = c.nodeName;
          if (tag === 'SCRIPT' || tag === 'STYLE') continue;
          if (tag === 'BR') { out.push(' '); continue; }
          walk(c);
          if (/^(DIV|P|TD|TH|TR|LI|TABLE|H[1-6])$/.test(tag)) out.push(' ');
        }
      }
    })(el);
    return out.join('').replace(/\s+/g, ' ').replace(/^ | $/g, '');
  }
  function cellInfo(td) {
    var links = [];
    var as = td.querySelectorAll('a');
    for (var i = 0; i < as.length; i++) {
      var t = text(as[i]);
      if (t) links.push({ t: t, h: as[i].getAttribute('href') || '' });
    }
    return { t: text(td), l: links, i: td.querySelectorAll('img').length };
  }
  function leafRowCount(table) {
    var n = 0;
    for (var r = 0; r < table.rows.length; r++) {
      var tr = table.rows[r];
      if (tr.cells.length >= 2 && !tr.querySelector('table')) n++;
    }
    return n;
  }
  function tableInfo(table) {
    var rows = [];
    for (var r = 0; r < table.rows.length; r++) {
      var tr = table.rows[r];
      if (tr.querySelector('table')) continue;
      var cells = [];
      for (var c = 0; c < tr.cells.length; c++) cells.push(cellInfo(tr.cells[c]));
      rows.push(cells);
    }
    return rows;
  }
  // The checklist is the table with the most plain rows; layout tables wrap other tables.
  function pick(doc) {
    var all = Array.prototype.slice.call(doc.querySelectorAll('table'));
    var scored = [];
    for (var k = 0; k < all.length; k++) scored.push({ el: all[k], n: leafRowCount(all[k]) });
    scored.sort(function (a, b) { return b.n - a.n; });
    var top = scored.slice(0, MAX_TABLES);
    var tables = [];
    for (var m = 0; m < top.length; m++) {
      if (top[m].n > 0) tables.push({ leafRows: top[m].n, rows: tableInfo(top[m].el) });
    }
    return { tables: tables, best: top.length && top[0].n > 0 ? top[0].el : null };
  }

  // Reads one document. Page links look like "?SomeName=3"; the name is read off the page,
  // not assumed.
  function capture(doc, url) {
    var first = pick(doc);

    var headings = [];
    var hs = doc.querySelectorAll('h1, h2, h3, h4');
    for (var h = 0; h < hs.length && headings.length < 6; h++) {
      var ht = text(hs[h]);
      if (ht) headings.push(ht);
    }

    var links = [];
    var seen = {};
    var anchors = doc.querySelectorAll('a');
    for (var p = 0; p < anchors.length && links.length < MAX_PAGES; p++) {
      // Card numbers are numeric links too; only links outside the checklist can be page links.
      if (first.best && first.best.contains(anchors[p])) continue;
      var pt = text(anchors[p]);
      var ph = anchors[p].getAttribute('href') || '';
      if (/^(\d{1,3}|next|last|prev|previous|first|»|«|›|‹|>|<|>>|<<)$/i.test(pt) && ph && !seen[pt + ph]) {
        seen[pt + ph] = 1;
        links.push(ph);
      }
    }

    var param = null;
    var total = 1;
    for (var q = 0; q < links.length; q++) {
      var pm = /[?&]([A-Za-z_]+)=(\d+)(?:&|#|$)/.exec(links[q]);
      if (!pm) continue;
      if (!param) param = pm[1];
      if (pm[1] === param) total = Math.max(total, parseInt(pm[2], 10));
    }
    total = Math.min(total, MAX_PAGES);
    var here = 1;
    if (param) here = parseInt(new URL(url).searchParams.get(param), 10) || 1;

    return {
      url: url,
      title: doc.title || '',
      headings: headings,
      bodyText: doc.body ? text(doc.body).slice(0, BODY_CAP) : '',
      tables: first.tables,
      param: param,
      total: total,
      here: here
    };
  }

  var note = document.createElement('div');
  note.setAttribute('style', 'position:fixed;z-index:2147483647;top:12px;right:12px;padding:10px 14px;background:#0f2a44;color:#fff;font:600 13px sans-serif;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.3)');
  var busy = 0;
  function say(msg) {
    note.textContent = 'Bindered: ' + msg;
    if (!note.parentNode && document.body) document.body.appendChild(note);
  }
  function startWork() { busy++; }
  function endWork() {
    busy--;
    if (busy <= 0 && note.parentNode) note.parentNode.removeChild(note);
  }

  function fetchDoc(url) {
    return fetch(url, { credentials: 'include' })
      .then(function (r) { if (!r.ok) throw new Error('The site answered ' + r.status + '.'); return r.text(); })
      .then(function (html) { return new DOMParser().parseFromString(html, 'text/html'); });
  }

  // Reads a document and every other page of its list, joining the rows in page order.
  function readAll(doc, url) {
    var info = capture(doc, url);
    var byPage = {};
    var firstTable = info.tables[0];
    byPage[info.here] = { rows: firstTable ? firstTable.rows : [], leaf: firstTable ? firstTable.leafRows : 0 };
    var failed = [];
    var todo = [];
    for (var n = 1; n <= info.total; n++) if (n !== info.here) todo.push(n);
    var fetched = 0;

    function finish() {
      var rows = [];
      var leaf = 0;
      var read = 0;
      for (var i = 1; i <= info.total; i++) {
        if (!byPage[i]) continue;
        rows = rows.concat(byPage[i].rows);
        leaf += byPage[i].leaf;
        read++;
      }
      var tables = info.tables.slice();
      var joined = { leafRows: leaf, rows: rows };
      if (tables.length) tables[0] = joined;
      else tables = [joined];
      return {
        url: info.url,
        title: info.title,
        headings: info.headings,
        bodyText: info.bodyText,
        tables: tables,
        pages: { param: info.param, total: info.total, read: read, failed: failed }
      };
    }

    function next() {
      if (!todo.length) return Promise.resolve(finish());
      var page = todo.shift();
      say('reading page ' + page + ' of ' + info.total + '…');
      var u = new URL(url);
      u.searchParams.set(info.param, String(page));
      u.hash = '';
      var pause = fetched++ ? PAUSE_MS : 0;
      return new Promise(function (resolve) { setTimeout(resolve, pause); })
        .then(function () { return fetchDoc(u.toString()); })
        .then(function (got) {
          var table = pick(got).tables[0];
          if (table) byPage[page] = { rows: table.rows, leaf: table.leafRows };
          else failed.push(page);
        })
        .catch(function () { failed.push(page); })
        .then(next);
    }
    return next();
  }

  // The window has to open inside the click itself, or the browser blocks it. It is a compact
  // window at the right of the screen so the page it reads from stays in view beside it.
  var scr = window.screen || {};
  var winLeft = (scr.availLeft || 0) + Math.max(0, (scr.availWidth || 0) - 620);
  var winTop = (scr.availTop || 0) + 40;
  // The name differs from the one the full-tab button used: the browser reuses an open window
  // of the same name as it is, so a tab left over from that button would have stayed a tab.
  var w = window.open(APP + '${CAPTURE_PATH}', 'bindered_capture_window', 'popup=yes,width=600,height=760,left=' + winLeft + ',top=' + winTop);
  if (!w) {
    alert('Bindered: the browser blocked the capture window. Allow pop-ups for this site, then click the button again.');
    return;
  }

  // A second click must not leave two listeners answering every request. Only retire the
  // earlier button once this click has its window, so a blocked pop-up cannot kill it.
  if (window.__binderedOff) window.__binderedOff();

  var captured = null;
  var appReady = false;
  function trySend() {
    if (!appReady || !captured) return;
    appReady = false;
    w.postMessage({ type: MSG.page, version: VERSION, page: captured }, APP);
  }

  startWork();
  var failure = null;
  // The page is read before any note is shown, so the note's own text never lands in the
  // captured page. The promise wrapper turns a synchronous throw into a failure too.
  new Promise(function (resolve) { resolve(readAll(document, location.href)); })
    .then(function (page) { captured = page; trySend(); })
    .catch(function (err) { failure = (err && err.message) || 'Could not read this page.'; })
    .then(endWork)
    .then(function () {
      if (!failure) return;
      say(failure);
      setTimeout(function () { if (!busy && note.parentNode) note.parentNode.removeChild(note); }, 6000);
    });

  function answerRead(id, address) {
    var target;
    try { target = new URL(address, location.href); } catch (e) { target = null; }
    if (!target || target.origin !== location.origin) {
      w.postMessage({ type: MSG.error, id: id, message: "That address isn't on this site." }, APP);
      return;
    }
    startWork();
    say('reading ' + target.pathname + '…');
    fetchDoc(target.toString())
      .then(function (doc) { return readAll(doc, target.toString()); })
      .then(function (page) { w.postMessage({ type: MSG.set, id: id, page: page }, APP); })
      .catch(function (err) {
        w.postMessage({ type: MSG.error, id: id, message: (err && err.message) || 'Could not read that page.' }, APP);
      })
      .then(endWork);
  }

  function onMessage(ev) {
    if (ev.origin !== APP || !ev.data) return;
    if (ev.data.type === MSG.ready) {
      appReady = true;
      trySend();
    } else if (ev.data.type === MSG.read) {
      answerRead(ev.data.id, String(ev.data.url));
    }
  }
  window.addEventListener('message', onMessage);
  window.__binderedOff = function () {
    window.removeEventListener('message', onMessage);
    window.__binderedOff = null;
  };
})`;

export function buttonCode(appOrigin: string): string {
  return `${BUTTON_SOURCE}(${JSON.stringify(appOrigin)}, ${BUTTON_VERSION}, ${JSON.stringify(MSG)});`;
}

// What goes in the bookmark's address.
export function buttonHref(appOrigin: string): string {
  return `javascript:${encodeURIComponent(buttonCode(appOrigin))}`;
}
