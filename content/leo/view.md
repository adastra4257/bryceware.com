---
title: Your Leo
head-title: Your Leo · read your list in a browser
description: Read your Leo list and notes in a browser, from the copy your iPhone keeps in your own iCloud. Sign in with your Apple Account. Nothing passes through a Leo server.
label: Leo · on the web
lede: Your list and notes, to read, on any computer.
nav-leo: true
kind: leo
---

This page shows the list and notes from the Leo on your iPhone. It reads them from your own iCloud, in this browser. Nothing passes through a Leo server, and this site never sees your list.

It is for reading. To add or tick off a task, use Leo on your iPhone or your Mac.

<div id="leo-view" hidden>
<p id="leo-status" class="label">Loading…</p>
<div id="apple-sign-in-button"></div>
<div id="apple-sign-out-button"></div>
<p id="leo-note"></p>
<div id="leo-tasks"></div>
<div id="leo-notes"></div>
</div>

<noscript>This page needs JavaScript to read your iCloud.</noscript>

<script src="https://cdn.apple-cloudkit.com/ck/2/cloudkit.js" defer></script>
<script src="/js/leo-view.js" defer></script>

## Before it works

1. On your iPhone, open Leo, then Menu, Connections, and turn on **Keep a copy in iCloud**.
2. Sign in above with the same Apple Account your iPhone uses. Apple asks for your password and a code; this site sees neither.

If you use Advanced Data Protection, Apple asks you to approve web access from one of your devices each time. If **Access iCloud Data on the Web** is off in your iCloud settings, this page cannot open your list, which is the point of that setting.

## What this page can see

Only Leo's copy in your iCloud: your list, today's note from Leo, and your notes. It cannot see your photos, mail or anything else in iCloud. It keeps nothing after you close it, and sends nothing to this site. Signing out above ends its access.

[Leo's privacy policy](/leo/privacy/) has the rest.
