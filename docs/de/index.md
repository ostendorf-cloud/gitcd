---
title: gitcd
description: Lege fest, wo gitcd deine Repositories ablegt und welche Git-Identität du für welches Remote verwendest.
icon: lucide:folder-git-2
---

gitcd klont deine Repositories nach einem festen Pfadlayout und wählt für jedes Remote die passende
Git-Identität. In der Shell reicht ein Teil des Namens, um ins Repository zu wechseln.

gitcd baut selbst keine Netzwerkverbindung auf, erfasst keine Nutzungsdaten und sucht nicht nach
Updates. Bei `clone` und `sync` verbindet sich Git mit deinen Remotes. `open` öffnet die Seite im Browser.

- [Installation](/getting-started/install): Homebrew, winget und die Release-Archive.
- [Beispiele](/guides/examples): drei Beispiele für die Einrichtung auf einem neuen Rechner.
- [Befehle](/reference/commands): jeder Befehl, seine Flags und seine Exit-Codes.
- [Konfigurationsreferenz](/reference/configuration): jeder Schlüssel der Konfigurationsdatei.
