---
title: The Leo reader
head-title: The Leo reader · firmware and setup
description: Leo's firmware for the Xteink X4 and X3 e-ink readers, built on CrossPoint. Download it, install it, pair it with the Leo app, and go back to stock CrossPoint.
label: Leo · e-ink reader
lede: Your list on paper-like e-ink, kept up to date by your phone.
nav-leo: true
kind: leo
---

The Leo reader is an Xteink X4 (or X3) e-ink reader running Leo's firmware. It starts on your list. It shows Today, your list, your routine and your gym session, and you tick things off with its buttons. Under Apps it also has your notes and the next two weeks of your calendar, to read. Your iPhone keeps it up to date over Bluetooth. It needs no Wi-Fi and no account.

It is still a reader. Leo's firmware is built on [CrossPoint](https://github.com/crosspoint-reader/crosspoint-reader), an open-source firmware for these devices, and your books are in **Apps**, under **Books**.

The reader is optional. Leo works without it.

## What you need

- An Xteink X4 or X3, with its microSD card.
- A computer with Chrome or Edge, and a USB-C cable that carries data.
- The Leo app on your iPhone.

## Install the firmware

::: steps
1. Download the newest `leo-…-x3-x4.bin` from the [Leo reader releases](https://github.com/adastra4257/leo-reader/releases/latest).
2. Connect the reader to your computer with the USB-C cable, and wake it.
3. Open CrossPoint's [web installer](https://crosspointreader.com/#flash-tools) in Chrome or Edge. Pick your device, choose **Custom .bin**, and give it the file you downloaded.
4. Wait for the reader to restart. It opens on Leo's list.
:::

If the reader already runs CrossPoint, you can skip the computer: copy the file to the microSD card, then on the reader open Settings, System, **SD Card Firmware Update**.

Some readers bought from third-party stores have USB installs locked at the factory. If the installer cannot see yours, read CrossPoint's [notes on locked devices](https://github.com/crosspoint-reader/crosspoint-reader#usb-locked-devices-xteink-unlocker) first. Readers bought from xteink.com are not locked.

## Pair it with your phone

::: steps
1. On the reader, open **Apps**, then **Settings**, and choose **Pair with phone**. It shows a six-digit code.
2. In the Leo app, open the menu (☰), then Connections, then **Pair a reader**.
3. Type the code when your iPhone asks for it.
:::

After that, choose **Sync** in Apps whenever you want, with your iPhone nearby.

Notes and the calendar need Leo 1.7.0 or later on the iPhone. The calendar also needs Leo to be allowed to read your calendars; turn it off for the reader in the app's Menu, Connections.

The reader has no lock: anyone holding it can read what is on it. It shows your list while it sleeps. To show nothing instead, open Apps, Settings, **While asleep**.

## Go back to stock CrossPoint

Install an official CrossPoint release the same way, from the [web installer](https://crosspointreader.com/#flash-tools). Your list stays on the microSD card, in the `leo` folder.

Don't use **Check for updates** on the reader while it runs Leo's firmware. That installs stock CrossPoint, which has no Leo screen.

If the reader won't start normally, hold the side Up button while you press Power. That opens the firmware picker on the microSD card.

## For tinkerers

The firmware's source is at [github.com/adastra4257/leo-reader](https://github.com/adastra4257/leo-reader), on the `leo` branch. `LEO.md` there explains the list format, the files on the card, and how the Bluetooth sync works. CrossPoint is MIT-licensed.

## Common questions

::: qa
Does the reader need Wi-Fi?
:   No. It syncs with your iPhone over an encrypted Bluetooth link, and keeps a full copy of your list on its card, so it works with no connection at all.

Can I add tasks on the reader?
:   Yes. *Add a task* on the list opens a keyboard. The task reaches your phone at the next sync.

Can I still read books?
:   Yes. **Books**, in Apps, opens CrossPoint as it always was.
:::

[Back to Leo](/leo/){.button}
