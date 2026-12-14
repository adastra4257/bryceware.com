// /leo/view: reads the copy of a person's Leo that their iPhone keeps in their
// own iCloud, and shows it. Read only. Everything happens in this browser:
// CloudKit JS talks to Apple, and nothing is sent to bryceware.com.
//
// The app's side is leo-app, App/Leo/Cloud.swift: record "state" in zone "Leo"
// of the private database has `view`, a small JSON file (LeoCore, Mirror.view).
//
// TOKEN is a CloudKit API token for the container, made in CloudKit Console
// (Tokens & Keys, API Tokens, sign-in callback "postMessage", allowed origin
// https://www.bryceware.com). It is public by design: it names this site to
// Apple and opens nothing without the person's own sign-in.
(function () {
  'use strict';
  var TOKEN = 'bf2d98c71edd0f910152f283c1115b4d4746b1ebdc3abd54ab18fdc201dbfd50'; // "Leo web view", Production, 2026-12-14
  var CONTAINER = 'iCloud.com.bryceware.leo';

  var box = document.getElementById('leo-view');
  if (!box) return;
  box.hidden = false;
  var status = document.getElementById('leo-status');
  var say = function (words) { status.textContent = words; };

  function el(tag, text, cls) {
    var node = document.createElement(tag);
    if (text) node.textContent = text;   // never innerHTML: the words are the person's own
    if (cls) node.className = cls;
    return node;
  }

  function dueLabel(due, today) {
    if (!due) return '';
    var days = Math.round((Date.parse(due) - Date.parse(today)) / 86400000);
    if (days === 0) return 'today';
    if (days === 1) return 'tomorrow';
    if (days < 0) return days === -1 ? 'yesterday' : -days + ' days ago';
    var when = new Date(due + 'T12:00:00');
    return when.toLocaleDateString(undefined, days < 7 ? { weekday: 'short' } : { month: 'short', day: 'numeric' });
  }

  function clock(minutes) {
    var h = Math.floor(minutes / 60), m = minutes % 60;
    return ((h + 11) % 12 + 1) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' AM' : ' PM');
  }

  function show(view) {
    document.getElementById('leo-note').textContent = view.note || '';
    var tasks = document.getElementById('leo-tasks');
    var notes = document.getElementById('leo-notes');
    tasks.textContent = '';
    notes.textContent = '';
    var sections = [['Today', function (t) { return !t.done && t.today; }],
                    ['Later', function (t) { return !t.done && !t.today; }],
                    ['Done', function (t) { return t.done; }]];
    sections.forEach(function (section) {
      var rows = (view.tasks || []).filter(section[1]);
      if (!rows.length) return;
      tasks.appendChild(el('h2', section[0]));
      var list = el('ul');
      rows.forEach(function (task) {
        var item = el('li');
        var words = el(task.done ? 's' : 'span', task.text);
        item.appendChild(words);
        var extra = [dueLabel(task.due, view.day), task.time != null ? clock(task.time) : ''].filter(Boolean).join(', ');
        if (extra) item.appendChild(el('span', '  ' + extra, 'label'));
        list.appendChild(item);
      });
      tasks.appendChild(list);
    });
    if (!(view.tasks || []).length) tasks.appendChild(el('p', 'Nothing on your list.'));
    (view.notes || []).forEach(function (note, index) {
      if (index === 0) notes.appendChild(el('h2', 'Notes'));
      var block = el('details');
      block.appendChild(el('summary', note.title));
      var text = el('pre', note.text);
      text.style.whiteSpace = 'pre-wrap';
      block.appendChild(text);
      notes.appendChild(block);
    });
  }

  function load(container) {
    say('Reading your list from iCloud…');
    container.privateCloudDatabase
      .fetchRecords([{ recordName: 'state' }], { zoneID: { zoneName: 'Leo' }, desiredKeys: ['view', 'made'] })
      .then(function (response) {
        if (response.hasErrors || !response.records || !response.records.length) {
          throw new Error('none');
        }
        var fields = response.records[0].fields || {};
        var file = fields.view && fields.view.value && fields.view.value.downloadURL;
        if (!file) throw new Error('none');
        return fetch(file).then(function (answer) { return answer.json(); }).then(function (view) {
          show(view);
          var made = fields.made && fields.made.value ? new Date(fields.made.value) : null;
          say(made ? 'As your iPhone had it at ' + made.toLocaleString() + '.' : 'From your iPhone.');
        });
      })
      .catch(function () {
        say('No copy of Leo was found in this iCloud account. On your iPhone, open Leo, Menu, Connections, and turn on Keep a copy in iCloud.');
      });
  }

  function start() {
    if (!TOKEN) { say('This page is not open yet.'); return; }
    if (!window.CloudKit) { say('Apple’s iCloud code could not be loaded. Check your connection, or a content blocker.'); return; }
    CloudKit.configure({
      containers: [{
        containerIdentifier: CONTAINER,
        environment: 'production',
        apiTokenAuth: { apiToken: TOKEN, persist: false,
                        signInButton: { id: 'apple-sign-in-button', theme: 'black' },
                        signOutButton: { id: 'apple-sign-out-button', theme: 'black' } }
      }]
    });
    var container = CloudKit.getDefaultContainer();
    var signedIn = function () {
      load(container);
      container.whenUserSignsOut().then(function () { location.reload(); });
    };
    say('Sign in with your Apple Account to read your list.');
    container.setUpAuth().then(function (user) {
      if (user) signedIn(); else container.whenUserSignsIn().then(signedIn);
    }).catch(function () { say('Apple did not answer. Try again in a moment.'); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
