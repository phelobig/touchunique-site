/* Touch Unique Studio — générateur de devis et de facture proforma.
   Autonome : aucune librairie externe, aucun appel réseau obligatoire.
   Les PDF sont assemblés côté navigateur (Helvetica + WinAnsiEncoding).
   Aucun paiement en ligne : les deux documents restent indicatifs. */
(function () {
  'use strict';

  var CONTENT = window.TU_CONTENT || {};
  var BRAND = CONTENT.brand || {};
  var CATALOG = window.TU_CATALOGUE || {};
  var PRODUCTS = CATALOG.products || [];
  var CATEGORIES = CATALOG.categories || [];
  var LEVELS = {
    essentiel: { label: 'Essentiel', coef: 1 },
    confort: { label: 'Confort', coef: 1.25 },
    premium: { label: 'Premium', coef: 1.5 }
  };
  var PHONE = BRAND.phone || '+226 55 04 15 30';
  var WA = BRAND.whatsapp || 'https://wa.me/22655041530';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function money(n) {
    return new Intl.NumberFormat('fr-FR').format(Math.round(Number(n) || 0)) + ' FCFA';
  }
  function pad(s, n) { s = String(s); while (s.length < n) s = '0' + s; return s; }
  function reference(prefix) {
    var d = new Date();
    var stamp = String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1, 2) + pad(d.getDate(), 2);
    return prefix + '-' + stamp + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  }
  function frenchDate() {
    return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date());
  }
  function setError(msg) {
    var el = $('#devis-error');
    if (!el) return;
    el.textContent = msg || '';
    el.hidden = !msg;
  }

  /* ---------- Prestations sélectionnables ---------- */
  function catLabel(id) {
    var c = CATEGORIES.find(function (x) { return x.id === id; });
    return c ? c.label : (id || 'Prestation');
  }
  function renderPrestations() {
    var root = $('#devis-prestations');
    if (!root || !PRODUCTS.length) return;
    var groups = [];
    PRODUCTS.forEach(function (p) {
      var g = groups.find(function (x) { return x.id === p.category; });
      if (!g) { g = { id: p.category, items: [] }; groups.push(g); }
      g.items.push(p);
    });
    root.innerHTML = groups.map(function (g) {
      return '<div class="devis-group"><h4>' + esc(catLabel(g.id)) + '</h4><div class="devis-options">' +
        g.items.map(function (p) {
          return '<label class="devis-option">' +
            '<input type="checkbox" class="d-item" data-name="' + esc(p.name) + '" data-price="' + Number(p.price || 0) + '" data-cat="' + esc(g.id) + '">' +
            '<span class="d-opt-body"><b>' + esc(p.name) + '</b><small>' + esc(catLabel(p.category)) + ' · ' + money(p.price) + '</small></span>' +
            '<input class="d-qty" type="number" min="1" max="20" value="1" aria-label="Quantité : ' + esc(p.name) + '">' +
            '</label>';
        }).join('') + '</div></div>';
    }).join('');
  }

  function lines() {
    var out = $$('.d-item:checked').map(function (cb) {
      var input = cb.parentNode.querySelector('.d-qty');
      var qty = Math.max(1, Math.min(20, parseInt(input && input.value, 10) || 1));
      var unit = Number(cb.dataset.price) || 0;
      return { name: cb.dataset.name, cat: cb.dataset.cat || '', qty: qty, unit: unit, total: qty * unit };
    });
    var custom = ($('#d-custom') || {}).value || '';
    var price = Number(($('#d-custom-price') || {}).value) || 0;
    if (custom.trim() && price > 0) {
      out.push({ name: custom.trim(), cat: 'Prestation sur mesure', qty: 1, unit: price, total: price });
    }
    return out;
  }
  function level() {
    var key = ($('#d-level') || {}).value || 'essentiel';
    return LEVELS[key] || LEVELS.essentiel;
  }
  function totals() {
    var list = lines();
    var sub = list.reduce(function (s, x) { return s + x.total; }, 0);
    var lvl = level();
    var adjust = Math.round(sub * (lvl.coef - 1));
    return { list: list, sub: sub, level: lvl, adjust: adjust, total: sub + adjust };
  }
  function renderSummary() {
    var root = $('#devis-summary');
    if (!root) return;
    var t = totals();
    root.innerHTML = '<div class="devis-summary-head"><span>Votre sélection</span><b>' + t.list.length + ' ligne(s)</b></div>' +
      (t.list.length ? '<ul class="devis-lines">' + t.list.map(function (x) {
        return '<li><span>' + esc(x.name) + '<small>× ' + x.qty + ' · ' + money(x.unit) + '</small></span><b>' + money(x.total) + '</b></li>';
      }).join('') + '</ul>' : '<p class="muted small">Ajoutez au moins une prestation ou une ligne sur mesure.</p>') +
      '<div class="devis-total"><span>Total indicatif<small>Niveau ' + esc(t.level.label) + ' · ' + money(t.sub) + (t.adjust ? ' + ' + money(t.adjust) : '') + '</small></span><b>' + money(t.total) + '</b></div>';
  }
  function collect() {
    var v = function (id) { return (($(id) || {}).value || '').trim(); };
    return {
      ref: reference('DEV'),
      date: frenchDate(),
      name: v('#d-name'),
      company: v('#d-company'),
      phone: v('#d-phone'),
      email: v('#d-email'),
      type: v('#d-type'),
      title: v('#d-title'),
      goal: v('#d-goal'),
      target: v('#d-target'),
      desc: v('#d-desc'),
      deadline: v('#d-deadline') || 'À convenir',
      notes: v('#d-notes'),
      totals: totals()
    };
  }
  function validate(d) {
    if (!d.name) return 'Indiquez votre nom.';
    if (!/^[+\d][\d\s().-]{6,}$/.test(d.phone)) return 'Indiquez un numéro WhatsApp valide.';
    if (!d.title) return 'Précisez l’objet du projet.';
    if (!d.desc && !d.goal) return 'Expliquez votre besoin : un objectif ou quelques détails suffisent.';
    if (!d.totals.list.length) return 'Choisissez au moins une prestation ou ajoutez une ligne sur mesure.';
    return '';
  }

  /* ---------- Message prêt à envoyer ---------- */
  function message(d) {
    return 'Bonjour Touch Unique, voici mon projet.\n\n' +
      'Référence : ' + d.ref + '\n' +
      'Nom : ' + d.name + (d.company ? '\nEntreprise : ' + d.company : '') + '\n' +
      'Téléphone : ' + d.phone + (d.email ? '\nE-mail : ' + d.email : '') + '\n\n' +
      'Objet : ' + d.title + '\nType : ' + d.type + '\n' +
      (d.goal ? 'Objectif : ' + d.goal + '\n' : '') +
      (d.target ? 'Cible : ' + d.target + '\n' : '') +
      (d.desc ? 'Détails : ' + d.desc + '\n' : '') +
      'Délai souhaité : ' + d.deadline + '\n\n' +
      'Prestations :\n' + d.totals.list.map(function (x) {
        return '• ' + x.qty + ' × ' + x.name + ' — ' + money(x.total);
      }).join('\n') + '\n' +
      'Niveau : ' + d.totals.level.label + '\n' +
      'Total indicatif : ' + money(d.totals.total) + '\n' +
      (d.notes ? '\nNotes : ' + d.notes : '') +
      '\n\nMerci de me confirmer le devis et le délai.';
  }

  /* ---------- Mini générateur PDF (sans dépendance) ---------- */
  var WINANSI = {
    '’': 0x92, '‘': 0x91, '“': 0x93, '”': 0x94, '–': 0x96, '—': 0x97,
    '…': 0x85, '€': 0x80, '«': 0xAB, '»': 0xBB, 'œ': 0x9C, 'Œ': 0x8C,
    '°': 0xB0, ' ': 0xA0, ' ': 0xA0, '›': 0x9B, '‹': 0x8B, '•': 0x95
  };
  function pdfEsc(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var cp = s.codePointAt(i);
      if (cp > 0xFFFF) { out += '?'; if (s.length > i + 1 && cp > 0xFFFF) i++; continue; }
      var b = WINANSI[s[i]];
      if (b == null) b = cp < 128 ? cp : (cp >= 0xA0 && cp <= 0xFF ? cp : 0x3F);
      if (b === 0x28 || b === 0x29 || b === 0x5C) out += '\\' + String.fromCharCode(b);
      else if (b > 126) out += '\\' + pad(b.toString(8), 3);
      else out += String.fromCharCode(b);
    }
    return out;
  }
  function txt(x, y, s, size, bold, color) {
    return (color || '0.10 0.11 0.14') + ' rg BT ' + (bold ? '/F2 ' : '/F1 ') + size +
      ' Tf 1 0 0 1 ' + x + ' ' + y + ' Tm (' + pdfEsc(String(s == null ? '' : s)) + ') Tj ET\n';
  }
  function rect(x, y, w, h, color) { return color + ' rg ' + x + ' ' + y + ' ' + w + ' ' + h + ' re f\n'; }
  function line(x1, y1, x2, y2, color, width) {
    return (color || '0.86 0.87 0.90') + ' RG ' + (width || 0.6) + ' w ' + x1 + ' ' + y1 + ' m ' + x2 + ' ' + y2 + ' l S\n';
  }
  function wrap(s, max) {
    var words = String(s || '').split(/\s+/), out = [], cur = '';
    words.forEach(function (w) {
      if (!w) return;
      if ((cur + ' ' + w).trim().length > max && cur) { out.push(cur); cur = w; }
      else cur = (cur ? cur + ' ' : '') + w;
    });
    if (cur) out.push(cur);
    return out;
  }
  function assemble(pages) {
    var n = pages.length, objs = {}, id, out = '%PDF-1.4\n', offsets = [0];
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    var kids = [];
    for (id = 0; id < n; id++) kids.push((5 + id) + ' 0 R');
    objs[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>';
    objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    for (id = 0; id < n; id++) {
      objs[5 + id] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ' +
        '/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (5 + n + id) + ' 0 R >>';
    }
    for (id = 0; id < n; id++) {
      var c = pages[id];
      if (c.charAt(c.length - 1) !== '\n') c += '\n';
      objs[5 + n + id] = '<< /Length ' + c.length + ' >>\nstream\n' + c + 'endstream';
    }
    var last = 4 + 2 * n;
    for (id = 1; id <= last; id++) {
      offsets[id] = out.length;
      out += id + ' 0 obj\n' + objs[id] + '\nendobj\n';
    }
    var xref = out.length;
    out += 'xref\n0 ' + (last + 1) + '\n0000000000 65535 f \n';
    for (id = 1; id <= last; id++) out += pad(offsets[id], 10) + ' 00000 n \n';
    out += 'trailer\n<< /Size ' + (last + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    return out;
  }
  function buildPdf(d, kind) {
    var isPro = kind === 'proforma';
    var title = isPro ? 'FACTURE PROFORMA' : 'DEVIS';
    var pages = [''], pi = 0, y = 842;

    function pageHeader(first) {
      var s = '';
      s += rect(0, 742, 595, 100, '0.831 0.078 0.184');
      s += txt(38, 800, 'TOUCH UNIQUE', 21, true, '1 1 1');
      s += txt(39, 779, 'STUDIO  ·  ACADÉMIE  ·  IA', 8.5, false, '1 1 1');
      s += txt(557, 800, title, 16, true, '1 1 1');
      s += txt(557, 782, first ? d.ref : d.ref + ' · suite', 8.5, false, '1 1 1');
      y = 718;
      return s;
    }
    pages[0] = pageHeader(true);

    function put(s) { pages[pi] += s; }
    function need(h) {
      if (y - h < 96) {
        pi++; pages.push(pageHeader(false));
      }
    }
    function section(label) {
      need(38);
      put(txt(38, y, label, 9, true, '0.831 0.078 0.184'));
      y -= 8;
      put(line(38, y, 557, y, '0.92 0.85 0.87', 1));
      y -= 16;
    }
    function field(label, value) {
      need(26);
      put(txt(38, y, label, 8, false, '0.45 0.47 0.52'));
      put(txt(150, y, value, 9.5, true));
      y -= 16;
    }
    function paragraph(label, text, max) {
      var rows = wrap(text, max || 96);
      need(18 + rows.length * 12);
      put(txt(38, y, label, 8, false, '0.45 0.47 0.52'));
      y -= 14;
      rows.forEach(function (r) { put(txt(38, y, r, 9.2)); y -= 12; });
      y -= 5;
    }

    // Identité du document
    field('Référence', d.ref);
    field('Date', d.date);
    field('Client', d.name + (d.company ? '  ·  ' + d.company : ''));
    field('Téléphone', d.phone);
    if (d.email) field('E-mail', d.email);
    y -= 6;

    section('PROJET');
    field('Objet', d.title);
    field('Type', d.type || 'Projet créatif');
    field('Délai souhaité', d.deadline);
    if (d.goal) paragraph('Objectif', d.goal);
    if (d.target) paragraph('Cible', d.target, 94);
    if (d.desc) paragraph('Détails', d.desc, 94);

    section('PRESTATIONS');
    put(rect(38, y - 4, 519, 20, '0.94 0.94 0.96'));
    put(txt(44, y + 2, 'Désignation', 8, true));
    put(txt(360, y + 2, 'Qté', 8, true));
    put(txt(415, y + 2, 'P.U.', 8, true));
    put(txt(500, y + 2, 'Total', 8, true));
    y -= 26;
    d.totals.list.forEach(function (x) {
      need(18);
      var name = x.name.length > 62 ? x.name.slice(0, 59) + '...' : x.name;
      put(txt(44, y, name, 8.7));
      put(txt(362, y, String(x.qty), 8.7));
      put(txt(402, y, money(x.unit), 8.7));
      put(txt(462, y, money(x.total), 8.7, true));
      put(line(38, y - 5, 557, y - 5, '0.93 0.93 0.95', 0.5));
      y -= 17;
    });

    need(70);
    y -= 8;
    put(txt(330, y, 'Sous-total', 9, false, '0.35 0.37 0.42'));
    put(txt(462, y, money(d.totals.sub), 9));
    y -= 17;
    if (d.totals.adjust) {
      put(txt(330, y, 'Niveau ' + d.totals.level.label + ' (×' + String(d.totals.level.coef).replace('.', ',') + ')', 9, false, '0.35 0.37 0.42'));
      put(txt(462, y, money(d.totals.adjust), 9));
      y -= 17;
    }
    put(rect(300, y - 26, 257, 30, '0.831 0.078 0.184'));
    put(txt(312, y - 8, 'TOTAL INDICATIF', 10, true, '1 1 1'));
    put(txt(462, y - 8, money(d.totals.total), 11, true, '1 1 1'));
    y -= 44;

    if (d.notes) paragraph('Notes', d.notes, 92);
    need(70);
    put(line(38, y, 557, y, '0.86 0.87 0.90', 0.8));
    y -= 14;
    var notice = isPro
      ? 'Facture proforma — document d’accompagnement, non payable. Aucun paiement en ligne n’est proposé. Les montants doivent être confirmés par écrit avant toute transaction.'
      : 'Devis indicatif, gratuit et sans engagement. Valable 15 jours. Il ne constitue pas une facture et n’appelle aucun paiement en ligne.';
    wrap(notice, 104).forEach(function (r) { put(txt(38, y, r, 8, false, '0.42 0.44 0.49')); y -= 11; });
    put(txt(38, 46, 'Touch Unique Studio  ·  ' + PHONE + '  ·  ' + WA, 8, true, '0.55 0.20 0.26'));
    put(txt(38, 32, 'Ouagadougou, Burkina Faso  ·  phelobig.github.io/touchunique-site', 7.5, false, '0.50 0.52 0.57'));

    pages.forEach(function (p, i) { pages[i] = p + txt(548, 32, 'Page ' + (i + 1) + ' / ' + pages.length, 7.5, false, '0.55 0.57 0.62') + '\n'; });
    return assemble(pages);
  }
  function download(name, content) {
    var blob = new Blob([content], { type: 'application/pdf' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  /* ---------- Enregistrement et envoi ---------- */
  function pushLead(d) {
    var L = window.TUSiteLeads;
    if (!L || !L.push) return false;
    try {
      L.push({
        id: 'TL-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(),
        ref: d.ref, at: new Date().toISOString(), source: 'Site web Touch Unique',
        type: 'Demande de devis', seen: false,
        client: { name: d.name, phone: d.phone, email: d.email },
        items: d.totals.list.map(function (x) { return { id: 'devis:' + x.cat, name: x.name, qty: x.qty, unitPrice: x.unit, lineTotal: x.total }; }),
        total: d.totals.total,
        details: [['Objet', d.title], ['Type', d.type || ''], ['Délai', d.deadline], ['Niveau', d.totals.level.label], ['Objectif', d.goal || ''], ['Détails', d.desc || '']],
        message: message(d), server: false
      });
      return true;
    } catch (e) { return false; }
  }
  function sendToServer(d) {
    var M = window.TUSMessages;
    if (!M || !M.server()) return Promise.resolve(false);
    try { M.saveIdentity({ name: d.name, phone: d.phone, email: d.email }); } catch (e) {}
    return M.send({
      thread: (M.identity() || {}).thread, name: d.name, email: d.email, phone: d.phone,
      text: message(d), kind: 'text'
    }).then(function () { return true; }).catch(function () { return false; });
  }
  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg; el.classList.add('show');
    setTimeout(function () { el.classList.remove('show'); }, 3400);
  }

  function build(kind) {
    var d = collect();
    var err = validate(d);
    if (err) { setError(err); return; }
    setError('');
    var saved = pushLead(d);
    sendToServer(d);
    download(
      (isPro(kind) ? 'Facture-Proforma-' : 'Devis-') + d.ref + '.pdf',
      buildPdf(d, kind)
    );
    toast(saved ? 'PDF téléchargé · demande enregistrée dans l’application.'
      : 'PDF téléchargé · confirmez votre demande sur WhatsApp.');
  }
  function isPro(kind) { return kind === 'proforma'; }

  function init() {
    if (!$('#devis-form')) return;
    renderPrestations();
    renderSummary();
    $('#devis-form').addEventListener('change', renderSummary);
    $('#devis-form').addEventListener('input', renderSummary);
    $('#devis-pdf').addEventListener('click', function () { build('devis'); });
    $('#proforma-pdf').addEventListener('click', function () { build('proforma'); });
    $('#devis-whatsapp').addEventListener('click', function () {
      var d = collect();
      var err = validate(d);
      if (err) { setError(err); return; }
      setError('');
      pushLead(d);
      var target = /^https:\/\/wa\.me\//i.test(WA) ? WA : 'https://wa.me/22655041530';
      window.open(target + '?text=' + encodeURIComponent(message(d)), '_blank', 'noopener,noreferrer');
      toast('Demande préparée dans WhatsApp — envoyez le message pour finaliser.');
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.TUDevis = { build: build, totals: totals, collect: collect };
})();
