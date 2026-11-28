/* Touch Unique Studio — Coffre numérique.
   Fichiers chiffrés (AES-GCM 256 dérivé par PBKDF2), mot de passe unique par achat,
   rotation automatique dès validation du paiement dans le studio.
   Aucun paiement en ligne simulé : la validation est faite par le studio. */
(function () {
  'use strict';

  var KEY = 'tus_vault_v1';
  var PW_HASH = 'fe0daa40c1d9861a1e618a5b1234a307bf4ba40c29d0aebd4b71714a47de1794';
  var MAIL_HASH = '9ed3cf96bc40214ea24334d2a5e2c20a340e45adcd0bac6c727aa506a5363bdd';
  var CONTENT = window.TU_CONTENT || {};
  var BRAND = CONTENT.brand || {};
  var WA = BRAND.whatsapp || 'https://wa.me/22655041530';
  var enc = new TextEncoder();
  var dec = new TextDecoder();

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
  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg; el.classList.add('show');
    setTimeout(function () { el.classList.remove('show'); }, 3600);
  }
  function err(msg) {
    var el = $('#vault-msg');
    if (!el) return;
    el.textContent = msg || ''; el.hidden = !msg;
  }
  function b64(u8) {
    var s = '';
    for (var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function unb64(s) {
    var raw = atob(String(s || ''));
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function hex(buf) {
    return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  async function hash(str) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(str))); }
  function randomCode(n) {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var out = '';
    for (var i = 0; i < n; i++) out += abc[Math.floor(Math.random() * abc.length)];
    return out;
  }
  function password() { return randomCode(4) + '-' + randomCode(4) + '-' + randomCode(4); }
  function ref() {
    var d = new Date();
    return 'TUV-' + String(d.getFullYear()).slice(2) + ('0' + (d.getMonth() + 1)).slice(-2) +
      ('0' + d.getDate()).slice(-2) + '-' + randomCode(4);
  }
  function load() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }
  function save(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 60))); }
    catch (e) { toast('Espace local insuffisant : réduisez la taille des fichiers.'); }
  }
  async function derive(pass, saltB64) {
    var base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: unb64(saltB64), iterations: 150000, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
    );
  }
  async function encrypt(plainB64, pass) {
    var salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    var iv = b64(crypto.getRandomValues(new Uint8Array(12)));
    var key = await derive(pass, salt);
    var cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, unb64(plainB64));
    return { salt: salt, iv: iv, data: b64(new Uint8Array(cipher)) };
  }
  async function decrypt(pkg, pass) {
    var key = await derive(pass, pkg.salt);
    var plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(pkg.iv) }, key, unb64(pkg.data));
    return new Uint8Array(plain);
  }
  function download(name, bytes, mime) {
    var blob = new Blob([bytes], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function packageOf(item) {
    return { v: 1, ref: item.ref, name: item.name, fileName: item.fileName, mime: item.mime,
      salt: item.salt, iv: item.iv, data: item.data };
  }

  /* ---------- Espace client ---------- */
  async function openClient() {
    err('');
    var r = ($('#vault-ref') || {}).value || '';
    var p = ($('#vault-password') || {}).value || '';
    if (!r.trim() || !p.trim()) return err('Indiquez la référence et le mot de passe reçus après paiement.');
    var pkg = null;
    var file = ($('#vault-package') || {}).files && $('#vault-package').files[0];
    try {
      if (file) pkg = JSON.parse(await file.text());
      else {
        var res = await fetch(encodeURIComponent(r.trim()) + '.json', { cache: 'no-store' });
        if (res.ok) pkg = await res.json();
      }
    } catch (e) { pkg = null; }
    if (!pkg) return err('Package introuvable. Sélectionnez le fichier .json reçu ou vérifiez la référence.');
    try {
      var bytes = await decrypt(pkg, p.trim().toUpperCase());
      var a = $('#vault-download');
      a.hidden = false;
      a.textContent = 'Télécharger ' + (pkg.fileName || pkg.name || 'le fichier') + ' ↓';
      a.onclick = function () { download(pkg.fileName || pkg.name, bytes, pkg.mime); toast('Fichier téléchargé.'); };
      $('#vault-found').innerHTML = '<b>' + esc(pkg.name || 'Fichier numérique') + '</b><small>' +
        esc(pkg.fileName || '') + ' · ' + bytes.length.toLocaleString('fr-FR') + ' octets · accès autorisé</small>';
      $('#vault-found').hidden = false;
    } catch (e) {
      return err('Mot de passe incorrect ou fichier altéré. Demandez un nouveau code après validation du paiement.');
    }
  }

  /* ---------- Espace studio ---------- */
  async function unlock() {
    var mail = ($('#vault-mail') || {}).value || '';
    var pass = ($('#vault-pass') || {}).value || '';
    if ((await hash(mail.trim().toLowerCase())) !== MAIL_HASH || (await hash(pass)) !== PW_HASH) {
      return err('Identifiants du studio incorrects.');
    }
    err('');
    $('#vault-lock').hidden = true;
    $('#vault-admin').hidden = false;
    renderAdmin();
  }
  function renderAdmin() {
    var root = $('#vault-items');
    if (!root) return;
    var list = load();
    if (!list.length) { root.innerHTML = '<p class="muted small">Aucun fichier numérique ajouté pour le moment.</p>'; return; }
    root.innerHTML = list.map(function (x) {
      return '<article class="vault-item">' +
        '<div class="vault-item-head"><b>' + esc(x.name) + '</b><span class="badge">' + esc(x.ref) + '</span></div>' +
        '<p class="small">' + esc(x.desc || '') + ' · ' + money(x.price) + ' · ' + esc(x.fileName) +
        ' · ' + x.sales + ' vente(s)</p>' +
        '<div class="vault-item-actions">' +
        '<button type="button" data-act="validate" data-ref="' + esc(x.ref) + '">Valider le paiement ↻</button>' +
        '<button type="button" data-act="reveal" data-ref="' + esc(x.ref) + '">Voir le mot de passe</button>' +
        '<button type="button" data-act="export" data-ref="' + esc(x.ref) + '">Exporter le package</button>' +
        '<button type="button" data-act="whatsapp" data-ref="' + esc(x.ref) + '">Envoyer sur WhatsApp</button>' +
        '<button type="button" data-act="delete" data-ref="' + esc(x.ref) + '">Supprimer</button>' +
        '</div>' +
        '<p class="vault-last small" id="last-' + CSS.escape(x.ref) + '"></p>' +
        '</article>';
    }).join('');
  }
  async function addProduct() {
    err('');
    var file = ($('#vault-file') || {}).files && $('#vault-file').files[0];
    var name = ($('#vault-name') || {}).value || '';
    var price = Number(($('#vault-price') || {}).value) || 0;
    if (!file) return err('Choisissez un fichier ou une archive ZIP.');
    if (!name.trim()) return err('Donnez un nom au produit numérique.');
    if (file.size > 4 * 1024 * 1024) return err('4 Mo maximum par fichier dans le stockage local du navigateur.');
    var plain = await new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(b64(new Uint8Array(fr.result))); };
      fr.onerror = reject;
      fr.readAsArrayBuffer(file);
    });
    var pass = password();
    var box = await encrypt(plain, pass);
    var list = load();
    list.unshift({
      ref: ref(), name: name.trim(), desc: ($('#vault-desc') || {}).value || '',
      price: price, fileName: file.name, mime: file.type || 'application/zip',
      plainB64: plain, password: pass, salt: box.salt, iv: box.iv, data: box.data,
      sales: 0, at: new Date().toISOString()
    });
    save(list);
    renderAdmin();
    $('#vault-add').reset();
    toast('Produit chiffré ajouté. Mot de passe initial : ' + pass);
  }
  async function action(btn) {
    var list = load();
    var item = list.find(function (x) { return x.ref === btn.dataset.ref; });
    if (!item) return;
    var act = btn.dataset.act;
    if (act === 'delete') {
      if (!confirm('Supprimer « ' + item.name + ' » du coffre ?')) return;
      save(list.filter(function (x) { return x !== item; }));
      renderAdmin(); return;
    }
    if (act === 'reveal') {
      var slot = document.getElementById('last-' + CSS.escape(item.ref));
      if (slot) slot.textContent = 'Mot de passe en cours : ' + item.password + ' · ' + item.sales + ' vente(s)';
      return;
    }
    if (act === 'export') {
      var pkg = packageOf(item);
      var blob = new Blob([JSON.stringify(pkg)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = item.ref + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      return toast('Package chiffré exporté : à déposer dans assets/vault/ sur le site.');
    }
    if (act === 'whatsapp') {
      var msg = 'Bonjour, votre achat « ' + item.name + ' » est confirmé.\nRéférence : ' + item.ref +
        '\nMot de passe unique : ' + item.password +
        '\nRendez-vous sur la boutique Touch Unique, rubrique Coffre numérique, puis saisissez la référence et ce mot de passe.\n\n' + WA;
      window.open(WA + '?text=' + encodeURIComponent(msg), '_blank', 'noopener,noreferrer');
      return;
    }
    if (act === 'validate') {
      if (!confirm('Confirmer que le paiement de « ' + item.name + ' » a bien été reçu ?')) return;
      var given = item.password;
      var fresh = password();
      var box = await encrypt(item.plainB64, fresh);
      item.password = fresh;
      item.salt = box.salt; item.iv = box.iv; item.data = box.data;
      item.sales = Number(item.sales) + 1;
      item.history = (item.history || []).concat([{ at: new Date().toISOString(), password: given }]).slice(-20);
      save(list); renderAdmin();
      var el = document.getElementById('last-' + CSS.escape(item.ref));
      if (el) el.innerHTML = '<b>Code à transmettre au client : ' + given + '</b><br>' +
        'Nouveau code actif pour la vente suivante : ' + fresh + '<br>' +
        '<span class="small">Le package pour la vente suivante a été téléchargé automatiquement : remplacez l’ancien fichier à la racine du dépôt GitHub du site.</span>';
      var blob = new Blob([JSON.stringify(packageOf(item))], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = item.ref + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast('Paiement validé · code ' + given + ' à transmettre · code renouvelé et package prêt.');
    }
  }
  function init() {
    if (!$('#coffre-form')) return;
    $('#coffre-form').addEventListener('submit', function (e) { e.preventDefault(); openClient(); });
    $('#vault-unlock').addEventListener('click', unlock);
    $('#vault-add-btn').addEventListener('click', addProduct);
    $('#vault-items').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (b) action(b);
    });
    renderAdmin();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.TUCoffre = { open: openClient, list: load };
})();
