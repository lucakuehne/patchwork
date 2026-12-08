# <img src="frontend/public/logo.svg" alt="Patchwork" height="48">

Störungen und Aufgaben an einem Ort, als Ersatz für Wekan bzw. Planka und HelpSpot.
Konzept: [Grundkonzept.md](Grundkonzept.md), getroffene Entscheidungen: [docs/Entscheidungen.md](docs/Entscheidungen.md).

## Funktionsumfang (MVP)

- **Ein Vorgang, zwei Typen:** Störung oder Aufgabe, Typwechsel mit einem Klick. Verlauf, Kommentare und Anhänge bleiben erhalten.
- **Tabs:** Eingang (Mails ohne Typ, mit «+ Neu» für einen Vorgang beliebigen Typs; Priorität und Zuständig gibt es erst mit einem Typ; die Knöpfe «Störung» und «Aufgabe» zeigen eine Leitfrage, beim Darüberfahren Beispiele, beides pflegbar unter Verwaltung → Allgemein, «Typ wählen»), Störungen (offene als Liste oder Board; Ansicht «Gelöst»), Aufgaben (offene als Board mit Drag & Drop oder Liste; Ansichten «Erledigt», «Abgelehnt» und «Wiederkehrend»). Im Menü zeigt der Eingang die Anzahl seiner Vorgänge; Störungen und Aufgaben zeigen je offenem Status ein Feld in der Statusfarbe mit der Anzahl (bei Aufgaben ohne das Backlog, d.h. den Start-Status der Aufgaben; ohne Vorgänge blass, beim Darüberfahren eine Liste mit den Namen). Störungen und Aufgaben haben zudem den Filter «Nur meine» (mir zugewiesen und die offenen ohne Zuständige, bei Aufgaben ausser im Backlog). Ein Vorgang im Fenster passt in den Bildschirm: Die Kopfzeile bleibt stehen, nur der Inhalt scrollt.
- **Wiederkehrende Aufgaben** (Aufgaben → Wiederkehrend): Vorlagen mit Titel (Platzhalter wie `{{Monat}}` für den Termin), Beschreibung, Checklisten, Zuständig, Priorität, Status, Meldeweg und Rhythmus (täglich, wöchentlich an Wochentagen, monatlich an einem Tag oder z.B. am zweiten Dienstag, jährlich; jeweils «alle N», mit Beginn und optional Ende). Patchwork legt die Aufgabe am Tag ihrer Fälligkeit um 06:00 an (mit Vorlauf früher), Termine am Wochenende wahlweise am Montag danach oder am Freitag davor. Vorschau der nächsten Termine, zuletzt angelegte Aufgaben, pausieren und «Jetzt anlegen».
- **Liste oder Board** für offene Störungen (Standard Liste, dringend zuerst) und offene Aufgaben (Standard Board), Umschalter in der Kopfzeile, pro Benutzer gespeichert. Das Board der Störungen zeigt dazu die gelösten, das der Aufgaben die erledigten der letzten Tage (Verwaltung → Allgemein, Vorgabe 5), Karten nach Priorität und Alter, Ziehen wechselt den Status. Die Liste der Aufgaben ist nach Status sortiert, dann wie im Board.
- **Vorgang als Seite oder Fenster:** Unter «Einstellungen» im Benutzermenü wählt man je Bereich (Eingang, Störungen, Aufgaben), ob ein Vorgang in einem grossen Fenster über der Liste (Standard) oder als Seite öffnet (`?item=PW-123`, «Zurück» schliesst es, «Als Seite öffnen» wechselt, die Seite dahinter scrollt nicht mit). Ctrl+Klick öffnet einen neuen Tab, Links aus Mails immer die Seite.
- **Kennung** aus Präfix und Nummer: Vorgänge aus Patchwork heissen PW-123, aus HelpSpot übernommene HS-17223; jeder Präfix hat seinen eigenen Nummernkreis. Adressen und Betreff tragen die volle Kennung (`/items/PW-123`, [PW-123]), ältere Links ohne Präfix gelten als PW. «PW-123» im Text von Beschreibung, Antworten und Notizen wird zum Link. Die Suche findet einen Vorgang über seine Kennung, eine Zahl allein über alle Präfixe.
- **HelpSpot-Import** (Verwaltung → HelpSpot-Import, Recht «Verwaltung»): übernimmt die Tickets aus HelpSpot über dessen Web Services API als Vorgänge HS-<Nummer>, mit Verlauf (öffentlich und intern), Anhängen und eingebetteten Bildern, ohne Papierkorb und Spam. Typ, Status (je Typ, offen/geschlossen) und Meldeweg lassen sich zuordnen, vorgefüllt mit Vorschlägen. Der Import läuft im Hintergrund (HelpSpot erlaubt etwa eine Anfrage pro Sekunde), lässt sich jederzeit wiederholen und holt dann nur Geändertes; dabei lösen keine Regeln und keine Mails aus. Ein Lauf nimmt «nur geschlossene Tickets» (Probeimport) oder «geschlossene und offene Tickets» (Stichtag, holt dann alle offenen); während er läuft, zeigt die Seite eine Hochrechnung der restlichen Dauer. Auswertungen und Portal zeigen die Vorgänge nicht. Antworten auf alte HelpSpot-Mails («Ticket:{12345}» im Betreff) landen im HS-Vorgang. «Kopien bereinigen» behandelt die Vorgänge, die Patchwork in der Parallelphase aus denselben Mails angelegt hat: je Paar wählt man, welcher bleibt (Vorschlag: der aus Patchwork bei Aufgaben und bei Antworten oder Notizen der IT, sonst der aus HelpSpot); der andere wird ohne Mails geschlossen und als Duplikat verknüpft.
- **Farbschema** Automatisch (wie Windows bzw. der Browser), Hell oder Dunkel: unter «Einstellungen» im Benutzermenü, im Portal im Menü beim Namen. Pro Benutzer gespeichert und auf jedem Gerät gültig; die Anmeldeseite zeigt die letzte Wahl in diesem Browser.
- **Filter und Sortierung** in Eingang, Störungen (offen und gelöst), bei den offenen Aufgaben und unter Erledigt/Abgelehnt: nach Priorität, Zuständig (auch «niemand»; beides nicht im Eingang), Status (wo es mehrere gibt) und Meldeweg; in den Listen zusätzlich Sortieren per Klick auf den Spaltenkopf (aufsteigend, absteigend, zurück). Die Auswahl bleibt pro Ansicht im Browser gespeichert und steht in der Adresse (z.B. `/incidents?priority=high`), damit man eine gefilterte Liste verlinken kann; ein Link mit Filtern geht vor. Ebenso Rolle und Suche unter Verwaltung → Benutzer.
- **Hinweise bei Störungen** für Admins als Balken oben: Mail-Abruf eines Postfachs seit 60 Minuten gestört, fehlgeschlagene ausgehende Mails (bis «Erneut senden» oder «Als erledigt markieren»), weniger als 10 % freier Platz auf dem Datenträger der Ablage, Postfächer mit ausgeschaltetem Mail-Abruf.
- **Anrede:** Patchwork, Portal und alle Mails sprechen per du an; gegenüber Meldern heisst ein Vorgang «Meldung».
- **Status pro Typ** in der Verwaltung bearbeitbar: flache Liste (Reihenfolge = Board-Spalten), Farbe und Häkchen «abgeschlossen», «Kleine Karten» (gleicher Inhalt kleiner im Board, Vorgabe Backlog und Erledigt) und «Zuständig Pflicht» (wer einen Vorgang von Hand in einen solchen Status setzt, wählt im Fenster «Wer ist zuständig?» jemanden, falls niemand zuständig ist; leeren lässt sich «Zuständig» dort nicht). Den Status neuer Vorgänge legt man im Ablaufdiagramm fest, indem man den Startpfeil auf einen offenen Status zieht. Pro Typ legen «Automatische Wechsel» fest, wohin eine Antwort des Melders führt, wohin automatisch geschlossen und abgelehnt wird und welcher Status auf den Melder wartet. Ein Ablaufdiagramm legt auf Wunsch fest, welche Wechsel von Hand erlaubt sind (Pfeile in den Ablehnen-Status steuern «Ablehnen») und zeigt die Ziele als Marken. Beim Typwechsel fragt ein Dialog nach dem neuen Status: Wird ein Vorgang zur Aufgabe (auch aus dem Eingang), wählt man den Status immer selbst (ohne Vorauswahl, ohne Ablehnen-Status); zur Störung ist er nach der Rolle des bisherigen Status vorgeschlagen.
- **E-Mail rein und raus:** mehrere Postfächer (IMAP/SMTP mit Passwort, Microsoft 365 über Microsoft Graph mit Anmeldung), die Patchwork nur liest (Mails bleiben ungelesen im Postfach), Abruf aus einem wählbaren Ordner ab einem einstellbaren Zeitpunkt, je Postfach ein- und ausschaltbar (der Versand läuft weiter), Abrufprotokoll je Postfach (aufklappbar in der Karte unter Verwaltung → Postfächer: Zeit, Mails nach Ergebnis, Dauer, automatisch oder «Jetzt abrufen» von wem, Fehlermeldung; automatische Abrufe ohne neue Mails und gleiche Fehler hintereinander je in einer Zeile zusammengefasst, Filter «Nur Fehler», 14 Tage aufbewahrt), Zuordnung von Antworten über Mail-Header oder `[PW-1234]` im Betreff, Eingangsbestätigung, öffentliche Antworten an Melder und CC-Beteiligte, interne Notizen, Benachrichtigungen an Zuständige, Stummschalten pro Vorgang.
- **Login:** lokale Benutzer und LDAP/AD (Rolle über AD-Gruppen). Erster Admin über den Einrichtungs-Assistenten.
- **Willkommens-Mail** für IT-Mitarbeitende und Admins, nur von Hand: Knopf «Willkommens-Mail senden» im Dialog des Benutzers; beim Anlegen oder einem Rollenwechsel auf IT bzw. Admin fragt Patchwork nach dem Speichern. Inhalt: Rolle, Link zu Patchwork, Benutzername und Art der Anmeldung (Windows-Konto bzw. lokales Passwort), nie ein Passwort. Vorlage «Willkommen» unter Verwaltung → E-Mail-Vorlagen; die Mail gehört zu keinem Vorgang (ohne `[PW-…]`).
- **Rechte je Rolle** (Verwaltung → Rechte): Tabelle der Rechte (Eingang, Störungen, Aufgaben je sehen und bearbeiten; Infrastruktur ansehen; Infrastruktur bearbeiten; Auswertungen; Verwaltung) für Admin, IT und Standard. Admins haben immer alle Rechte, Standard-Benutzer keine (nur das Portal); die Rechte der IT stellt man ein, mindestens eines von Eingang, Störungen, Aufgaben oder Infrastruktur ansehen. Änderungen gelten sofort. Ohne Zugriff fehlt der Bereich in Navigation, Zählern und Suche, seine Vorgänge sind gesperrt (auch per Link) und erscheinen in Verknüpfungen und im Verlauf nur mit der Nummer. Typen ohne Zugriff stehen beim Erfassen und Umklassieren nicht zur Wahl. IT-Mitarbeitende bleiben dort als Zuständige wählbar und erwähnbar, erhalten dazu aber keine Mails (auch nicht als Beteiligte).
- **Als anderer Benutzer arbeiten** (Recht «Verwaltung», Verwaltung → Benutzer → «Als dieser Benutzer arbeiten», für aktive IT- und Admin-Konten und für Standard-Benutzer, die das Portal nutzen dürfen): Die Sitzung läuft mit den Rechten dieses Benutzers, z.B. um Antworten in seinem Namen zu testen oder um zu sehen, was ein Melder im Portal sieht; ein roter Balken oben führt zurück.
- **Zuletzt aktiv** (Verwaltung → Benutzer): neben der letzten Anmeldung, wann jemand zuletzt in Patchwork oder im Portal etwas getan hat (auf die Minute; das automatische Nachladen eines offenen Tabs zählt nicht, «Als dieser Benutzer arbeiten» zählt beim Admin).
- **Benutzer aus dem AD vorab anlegen** (Verwaltung → Benutzer → «+ Benutzer» → «Aus dem AD»), z.B. um Vorgänge zuzuweisen, bevor sich jemand zum ersten Mal anmeldet. Rolle «Aus AD-Gruppen» oder von Hand festgelegt (gilt dann auch bei der Anmeldung).
- **Volltextsuche** über Titel, Beschreibung und Timeline (PostgreSQL).
- **Meldeweg** jedes Vorgangs (E-Mail, Portal, Telefon, Persönlich, Teams/Chat, Intern für selbst bemerkte Dinge …), gepflegt unter Verwaltung → Meldewege mit Symbol. E-Mail und Portal setzt Patchwork selbst, beim internen Erfassen ist er Pflicht; je Typ lässt sich dort ein Meldeweg vorbelegen. In den Listen steht das Symbol, in den Auswertungen ein Diagramm nach Meldeweg.
- **Bilder im Text** in Antworten, Notizen, Beschreibungen und im Portal: über den Knopf «Bild», mit Ctrl+V (z.B. ein Screenshot) oder per Hineinziehen, PNG, JPEG, GIF und WebP bis 10 MB. Sie erscheinen auf Textbreite verkleinert, ein Klick öffnet sie in voller Grösse. In Mails sind sie eingebettet statt angehängt.
- **Eingebettete Bilder eingehender Mails** stehen an ihrer Stelle im Text, auch in Antworten und Notizen per Mail (dort über die Marken `[cid:…]` von Outlook bzw. `[image: …]` von Gmail im Text). Bilder, die nur im zitierten Verlauf einer Antwort stehen, übernimmt Patchwork nicht.
- **Vorschau von Anhängen** in einem Fenster statt als Download: Bilder, Text (.txt, .log, .csv, .json, .xml, .ini, .yaml …), PDF und Mails (.eml, Outlook-.msg) mit Kopf, Text, eingebetteten Bildern und ihren Anhängen. Überall, wo Anhänge stehen (Verlauf, Meldung, Originalmail, versendete Mails, Protokolle, Portal), mit «Herunterladen»; übrige Dateitypen sowie Ctrl+Klick laden direkt herunter.
- **Aus einer echten Mail simulieren** (Testbetrieb, Admin): im Fenster «Originalmail» eines Vorgangs oder unter Verwaltung → Eingehende Mails «Als simulierte Mail …». Der Dialog übernimmt Absender, Postfach, Betreff, Text und Anhänge, alles änderbar; optional als Antwort auf einen bestehenden Vorgang und mit «Original verwerfen». So lässt sich z.B. eine im Eingang gelandete Antwort auf ein HelpSpot-Ticket durchspielen.
- **Ausgehende Mails** (Verwaltung → Ausgehende Mails): Protokoll jeder Mail, die Patchwork verschickt oder zurückhält, vollständig mit Anhängen und als .eml, mit Status (versendet, teilweise versendet, nicht versendet, Fehler) und «Erneut senden» bei Fehlern. Jede Mail zeigt ihre Zustellversuche (Zeit, Ergebnis, automatisch oder erneut gesendet von wem, Fehlermeldung) und den nächsten geplanten Versuch. Wie oft und in welchen Abständen Patchwork nach einem Fehler erneut versucht, steht in der Karte «Wiederholungen» (Vorgabe: 10-mal, ab 1 Minute, Abstand verdoppelt bis 60 Minuten). Mails eines Postfachs gehen in der Reihenfolge hinaus, in der sie entstanden: Solange eine ältere wegen eines vorübergehenden Fehlers (z.B. Server nicht erreichbar) auf ihren nächsten Versuch wartet, steht die neuere auf «wartet»; lehnt der Server eine Mail dauerhaft ab (z.B. Empfänger unbekannt), wird sie nicht wiederholt und hält die übrigen nicht auf. Mit Kästchen je Zeile (oder alle der Liste) gibt es Massenaktionen: «Erneut senden», «Als .eml herunterladen» (mehrere als ZIP) und «Als erledigt markieren». Im Verlauf eines Vorgangs stehen die automatischen Mails an Melder und Beteiligte (Eingangsbestätigung, Abgeschlossen, Abgelehnt, Duplikat-Hinweise, Erinnerung, automatisch geschlossen) als kurze Zeile, z.B. «Mail «Abgeschlossen» an Anna Muster», mit Vermerk bei Abweichungen; «ansehen» öffnet die Mail, wie sie versendet wurde. In der Liste steht die Art der Mail (z.B. «Erinnerung»), ein «?» daneben und bei jedem Auslöser im Testbetrieb erklärt, an wen und wann sie geht, bei Mails einer Regel mit dem aktuellen Stand (z.B. «Derzeit keine aktive Regel»). Duplikat-Hinweise stehen beim Original und beim Duplikat. Bei öffentlichen Antworten öffnet «Mail ansehen» dieselbe Ansicht. Benachrichtigungen an die IT erscheinen nicht im Verlauf.
- **Eingehende Mails** (Verwaltung → Eingehende Mails): Protokoll jeder abgeholten Mail mit Ergebnis (neuer Vorgang, Antwort, interne Notiz, automatische Antwort, ignoriert mit Grund, Fehler), vollständig mit Anhängen und als .eml, «Erneut verarbeiten» bei Fehlern. Die Originalmail einer Nachricht öffnet sich auch im Vorgang als Ansicht.
- **Mails importieren** (Eingang → «Mail importieren» oder per Ziehen auf den Eingang, direkt aus Outlook oder als .eml/.msg): Mails, die an eine andere Adresse gingen, übernimmt Patchwork wie eine Mail an das Standard-Postfach (neuer Vorgang im Eingang oder Antwort im bestehenden Vorgang). Vorher eine Vorschau mit Hinweisen (schon vorhanden, vermutlich eine Weiterleitung, keine Mail); die Eingangsbestätigung nach Wahl, mit Hinweis auf die richtige Adresse (Vorlage «Hinweis bei importierten Mails»). In der Meldung steht «importiert von …, gesendet …», im Protokoll der eingehenden Mails «importiert».
- **Aktionsprotokoll** (Verwaltung → Aktionsprotokoll, Recht «Verwaltung»): jede Änderung durch eine Person in Patchwork und im Portal (Vorgänge, Verwaltung, persönliche Einstellungen) und An- und Abmeldungen, auch fehlgeschlagene und «Als dieser Benutzer arbeiten», mit Zeit, Person, Bereich, Aktion und Objekt (Vorgang mit Link). Ohne Systemaktionen wie Regeln oder Mailabruf. Filter nach Person, Bereich, Zeitraum und Suche (Kennung oder Text) in der Adresse. Einträge bleiben sechs Monate.
- **E-Mail-Vorlagen** (Verwaltung → E-Mail-Vorlagen): Betreff und Text aller Mails an Melder und IT, dazu Link- und Fusszeile, Text im WYSIWYG-Editor mit Platzhaltern wie `{{Titel}}`, `{{Melder Vorname}}` oder `{{Zuständig Nachname}}` (per Klick einfügen, hervorgehoben), mit Vorschau und «Auf Standard zurücksetzen». Die Nummer `[PW-123]` steht immer vor dem Betreff. Das Aussehen ist fest und schlicht, ohne Bilder: Eine Link-Zeile mit nur einem Link wird zum kleinen blauen Knopf, öffentliche Antworten beginnen mit «Name hat geantwortet:» und stehen als Zitat darunter, die Mail «Zugewiesen» zeigt Status, Typ · Priorität, Melder und den Anfang der Beschreibung.
- **Testbetrieb** (Verwaltung → Ausgehende Mails), je Block «Generell» (Vorgänge im Eingang ohne Typ, Mails ohne Vorgang), «Störungen» und «Aufgaben»: zwei frei kombinierbare Empfängerkreise, IT-Mitarbeitende (Rolle IT oder Admin) und alle übrigen, je an niemanden, nur an ausgewählte oder an alle, mit eigener Auswahl pro Block. Je Block lässt sich bei jedem Auslöser (Eingangsbestätigung, öffentliche Antwort, Zugewiesen usw.) davon abweichen, in beide Richtungen: «an niemanden», «nur an ausgewählte» (Personen des Blocks) oder «an alle» für beide Kreise; «Abgelehnt» erscheint nur bei Typen mit Ablehnen-Status. Massgebend ist der Typ des Vorgangs beim Versand. Mails an andere Empfänger stellt Patchwork zusammen, versendet sie aber nicht; geht eine Mail nur an einen Teil der Empfänger, stehen im Kopf nur diese. Öffentliche Antworten tragen in der Timeline den Vermerk «nicht versendet» bzw. «teilweise versendet», alle Benutzer sehen oben einen Hinweis. Antworten auf ausgehende Mails und neue Mails lassen sich simulieren: Patchwork verarbeitet sie wie echte, sie landen aber nicht im Postfach und sind als «simuliert» gekennzeichnet.
- **Parallelbetrieb** mit einem System, das die Mails abholt und danach löscht (z.B. HelpSpot): Eine Regel im Postfach legt eine Kopie jeder eingehenden Mail in einen eigenen Ordner, den man beim Postfach in Patchwork wählt. Bei der Umstellung die Regel löschen und wieder den Posteingang wählen.

## Etappe 2

- **Portal** unter `/portal` für Standard-Benutzer (Anmeldung mit dem AD-Konto): eigene Vorgänge (offen/abgeschlossen) mit dem Statusnamen (im Eingang «Eingegangen»), neue Meldungen («Etwas funktioniert nicht» / «Ich brauche etwas»), Antworten mit Anhängen. Antworten der IT stehen mit dem Namen des Bearbeiters, eine Ablehnung ohne Namen. Beteiligte (z.B. in CC) sehen die Meldung unter «Beteiligt» wie der Melder und können dort antworten; Melder und Beteiligte sehen, wer beteiligt ist. Neue Meldungen landen mit dem Typ-Vorschlag des Melders im Eingang. Wer das Portal nutzen darf, stellt man unter Verwaltung → Allgemein ein: niemand (Standard), nur ausgewählte (Personen und Mitglieder einer AD-Gruppe) oder alle; ohne Freischaltung enthalten Mails an den Melder keinen Link zum Portal. Ist es freigeschaltet, zeigt die Karte die Adresse des Portals (aus `PUBLIC_URL`) zum Kopieren.
- **Verknüpfungen** zwischen Vorgängen: «Bezieht sich auf», «Behebt / Wird behoben durch», «Duplikat von / Hat Duplikat» (nur über «Zusammenführen …»). Wird ein behebender Vorgang erledigt, erhält der Zuständige des behobenen eine Mail.
- **Duplikate** (nur bei gleichem Melder) werden automatisch geschlossen und ins Original übernommen: Meldung, Nachrichten und interne Notizen mit Anhängen, zu ihrer ursprünglichen Zeit. Der Melder erhält einen Hinweis per Mail, und Antworten landen beim Original. Vorgänge verschiedener Melder bleiben eigene Vorgänge und lassen sich mit «Bezieht sich auf» verknüpfen. «Zusammenführen …» im Vorgang schlägt dafür die offenen Vorgänge desselben Melders vor, z.B. wenn jemand zwei Mails zur selben Sache schreibt. Details in [docs/Entscheidungen.md](docs/Entscheidungen.md).
- **Checklisten** für Aufgaben, mehrere pro Aufgabe, mit Fortschrittsbalken auf Board und Listen; Abhaken und Zurücknehmen stehen im Verlauf. Abschliessen mit offenen Punkten nur nach Rückfrage. **Vorlagen** pflegt der Admin unter Verwaltung → Checklisten-Vorlagen.
- **Aufgaben:** optionales Fälligkeitsdatum (überfällig rot, heute orange, am Fälligkeitstag ab 07:00 eine Mail an den Zuständigen, Vorlage «Fällig»). Auf dem Board übernehmen die Spalten leicht die Farbe ihres Status, «+» in einer offenen Spalte erstellt eine Aufgabe in diesem Status; eine neue Aufgabe öffnet sich nicht, die Meldung bietet «Öffnen». Die Karten zeigen, ob es eine Beschreibung gibt (Vorschau beim Darüberfahren), und die Anzahl Kommentare. Karten im Backlog (Start-Status) sind leicht ausgegraut wie die erledigten. Das Antwortfeld steht bei Aufgaben auf «Intern».
- **Erwähnen:** Mit «@» in Antworten und Notizen eine IT-Mitarbeiterin oder einen IT-Mitarbeiter erwähnen; die Person erhält die Mail «Erwähnt», der Melder sieht «@Vorname Nachname» als Text.
- **Neuer Eintrag:** Schreibt jemand anderes im Vorgang (interne Notiz, öffentliche Antwort) oder landet eine Mail als interne Notiz (von Unbeteiligten oder von IT-Mitarbeitenden), erhält der Zuständige die Mail «Neuer Eintrag»; nicht bei eigenen Einträgen, automatischen Mails und wenn er erwähnt ist (dann «Erwähnt»).
- **Stummschalten** von Benachrichtigungen ist vorläufig ausgeblendet und wirkt nicht.
- **Personensuche** für Melder und Beteiligte nach Name, Benutzername und E-Mail, auch im AD.
- **Melder beim Erfassen:** Erfasst die IT einen Vorgang, ist der Melder leer und Pflicht, damit man bewusst die richtige Person einträgt; «Ich» neben der Bezeichnung trägt die eigene Person ein.
- **Titel höchstens 90 Zeichen** beim Erfassen (auch im Portal), beim Bearbeiten und bei wiederkehrenden Aufgaben (dort mit dem längsten Wert der Platzhalter, z.B. «September»); ab 60 Zeichen zeigt ein Zähler «63/90». Titel aus Mail-Betreffen dürfen länger sein, bis jemand sie bearbeitet.
- **Status beim Senden:** «Antwort senden ▾» bzw. «Notiz speichern ▾» öffnet die Liste «bleibt «…»» und der Status, in die man von Hand wechseln darf (ohne Ablehnen); ein Klick sendet, nichts ist vorgewählt, Ctrl+Enter öffnet die Liste. Antwort und Wechsel sind eine Einheit (fehlt ein Zuständiger oder sind Checklisten-Punkte offen, fragt Patchwork nach; bei Abbruch bleibt der Text). Schliesst eine öffentliche Antwort den Vorgang ab, geht eine Mail «Antwort mit Abschluss» statt der Antwort und der Mail «Abgeschlossen». Im Eingang ohne Liste.
- **Im Namen eines anderen** (Recht «Verwaltung»): Im Antwortfeld wählt man unter «Als» eine aktive IT- oder Admin-Person; die Antwort oder Notiz gilt als ihre (Verlauf, Mails, Textbausteine), intern zeigt der Name beim Darüberfahren «erfasst von …». Melder sehen davon nichts.
- Eigene **interne Notizen** lassen sich 3 Minuten lang bearbeiten (auch vom Admin, der sie im Namen eines anderen erfasst hat) und in derselben Zeit öffentlich machen: Nach einer Rückfrage wird die Notiz zur öffentlichen Antwort, mit Mail an Melder und Beteiligte, an ihrer Stelle im Verlauf. Admins können Datum und Uhrzeit jeder internen Notiz anpassen («Zeit anpassen», nicht in die Zukunft); die Notiz rückt an die neue Stelle und zeigt «Zeit angepasst» mit der ursprünglichen Zeit. Mehrere Änderungen kurz hintereinander erscheinen als eine Zeile in der Timeline.

## Etappe 3

- **Regeln** (Verwaltung → Regeln) für neue Mails, neue Portal-Meldungen und Antworten. Bedingungen: Absender bzw. Domain, Betreff, Text, Postfach, AD-Gruppe, mit UND/ODER und Gruppen. Aktionen: Typ (bei «Aufgabe» mit dem Status, auch einem abgeschlossenen; dann erhält der Melder nach der Eingangsbestätigung die Mail «Abgeschlossen»), Priorität, Zuständig, Checklisten-Vorlage, Eingangsbestätigung unterdrücken, Verwerfen. Abarbeitung von oben nach unten, Vorschau auf die letzten 30 Tage.
- **Zeitgesteuerte Regeln:** «seit N Tagen in …» mit Auswahl offener Status oder «Wartet auf den Melder», z.B. Eskalation per Priorität und Zuständigem oder beim Warten auf den Melder eine Erinnerung und das automatische Schliessen.
- **Textbausteine** (Verwaltung → Textbausteine) im WYSIWYG-Editor mit Platzhaltern wie `{{Melder Vorname}}`, `{{Zuständig Nachname}}` oder `{{Bearbeiter Vorname}}`, die sich per Knopf einfügen lassen, im Antwortfeld über «Textbaustein» einfügbar.
- **Vor- und Nachname** je Benutzer für die Platzhalter: AD-Konten aus `givenName` und `sn`, sonst aus dem Namen geschätzt («Muster, Anna», «anna.muster»), unter Verwaltung → Benutzer korrigierbar.
- **Infrastruktur** (Hauptnavigation) mit den Reitern «Pläne», «Racks», «Modelle» und «Hersteller». **Pläne:** Standorte, Gebäude, Stockwerke und ihre Räume als Baum (die Räume zu Beginn zugeklappt, ein Klick zeigt den Raum im Plan), je Stockwerk ein massstabsgetreuer Grundriss: ein **Umriss** (Pflicht, umschliesst alles; Flächen, die über ihn hinausgehen, lassen ihn wachsen), **Flächen** nach Art (Raum, Gang/Flur, Eingang/Foyer, Treppenhaus, Lift, offener Bereich, Schacht, Aussenbereich; Name nur bei Räumen Pflicht), **Bauteile** (Wände als gerade Stücke mit eigener Dicke, mittig oder bündig, Klick für Klick gezeichnet oder «Wände entlang der Fläche» bzw. «… des Umrisses», mehrere mit Shift+Klick; Säulen eckig oder rund; Türen, auch zweiflüglig mit ungleichen Flügeln, in einer Wand; Racks) und Beschriftungen, optional mit einem Plan als Vorlage (Bild oder PDF-Seite, Massstab über eine bekannte Strecke). Raster 5 cm, nah herangezoomt 1 cm, mit Alt frei; Ecken und Kanten rasten ein, Säulen, Racks und Flächen docken an Wandseiten und Kanten an, Wände rasten rechtwinklig oder in Flucht zueinander ein. Suche nach Flächen mit Namen, Messen, Ebenen (Plan, Flächen, Bauteile, Beschriftungen) ein- und ausblenden (je Stockwerk für alle gespeichert, beim Ansehen vorübergehend umschaltbar), Drucken auf A4 quer im Massstab; «Ganzes Stockwerk zeigen» und der Druck richten sich nach dem Umriss. Anlegen, Bearbeiten (mit «Speichern» und «Verwerfen», Rückgängig und Wiederholen auch mit Ctrl+Z und Ctrl+Y) und Löschen braucht das Recht «Infrastruktur bearbeiten», das Ansehen «Infrastruktur ansehen». **Racks:** im Plan als Rechteck im Aussenmass mit der Vorderseite als dicke Linie und dem Luftstrom als Pfeil, drehbar (auch «90° drehen»), mit Name (eindeutig im Stockwerk), Beschreibung, Montage (bodenstehend oder Wandmontage), Höheneinheiten, Nummerierung, Massen aussen und innen, Eigengewicht, Maximalgewicht, Luftstrom und den vier Seiten vorne, hinten, links und rechts (offen, Wand, Tür einflüglig mit Anschlag links oder rechts, Tür zweiflüglig; Türen im Plan mit Türblatt und Bogen gezeichnet). **Modelle und Hersteller:** Ein Modell hat einen Hersteller (Name, Website, Bemerkung), eine Bezeichnung, eine Artikelnummer und alle Angaben eines Racks ausser Name, Beschreibung und Ort. Ein Rack mit Modell übernimmt diese Angaben (gesperrt); eine Änderung am Modell gilt sofort für alle seine Racks. Verwendete Hersteller und Modelle lassen sich nicht löschen. Der Reiter «Racks» listet alle Racks mit Modell, Montage, HE, Ort (Standort · Gebäude · Stockwerk · Raum, in dem die Mitte liegt) und Gewicht, mit Suche und Filtern (auch nach Hersteller); ein Klick zeigt die Angaben, «Im Plan zeigen» öffnet den Plan beim Rack. Anlegen und Ändern geht auch in der Liste: Ein dort angelegtes Rack (oder eines in einem anderen Stockwerk) steht im Plan unter «Noch zu platzieren» und wird beim Bearbeiten mit «Platzieren» gesetzt; «Aus dem Plan nehmen» legt es dorthin zurück. Filter «Nur noch zu platzieren». Frühere Links auf `/plans` führen zu `/infrastructure/plans`.
- **Auswertungen** (Recht «Auswertungen», in der Hauptnavigation, alle Vorgänge), umschaltbar zwischen Störungen, Aufgaben und Alle (Wahl im Browser gemerkt): neue und abgeschlossene Vorgänge im Verlauf, offene nach Status, Priorität und Zuständigem, Meldeweg, häufigste Melder, älteste offene Vorgänge. Dazu je Ansicht: bei Störungen wiedereröffnete, Dauer bis «Gelöst» (auch je Priorität) und erste Antwort; bei Aufgaben Erledigt und Abgelehnt getrennt, Backlog, überfällige Aufgaben und Durchlaufzeit ab dem Backlog; bei Alle verworfene, die Zeit bis zur Zuordnung aus dem Eingang und «Typ korrigiert» (Zuweisungen von Störung bzw. Aufgabe im Zeitraum, die danach wechselten, je Person bzw. Regel und als Liste der Fälle). Zeitraum wählbar, Export als CSV, Diagramme als Bild und der ganze Bericht als PDF, jeweils für die gewählte Ansicht.

## Technik

| Bereich | Wahl |
| --- | --- |
| Backend | NestJS 11, Drizzle ORM, PostgreSQL (Volltextsuche `german`) |
| Hintergrundjobs | pg-boss 10 (Mail-Abruf jede Minute, Versand mit Wiederholung) |
| Frontend | Vue 3, Vite, Pinia, vuedraggable; vom Backend als statische Dateien ausgeliefert |
| Paketverwaltung | pnpm (Workspaces `backend`, `frontend`) |

## Entwicklung

Voraussetzungen: Node.js ≥ 22.12, pnpm 10, PostgreSQL.

```bash
pnpm install
cp .env.example .env   # DATABASE_URL und APP_SECRET anpassen
pnpm dev:backend       # API auf http://localhost:8080 (Migrationen laufen beim Start)
pnpm dev:frontend      # Oberfläche auf http://localhost:5173 (leitet /api an 8080 weiter)
```

Im Entwicklungsserver (Port 5173) gibt es unten einen schwebenden Knopf für die Vue Devtools, mit Komponenten-Inspektor und
«In der IDE öffnen» (Standard: VS Code, sonst z.B. `LAUNCH_EDITOR=webstorm`). Im gebauten Frontend (Port 8080) funktioniert
nur die Browser-Erweiterung, und nur wenn mit `pnpm build:devtools` gebaut wurde. Das Docker-Image baut immer ohne Devtools.

Beim ersten Aufruf erscheint der Einrichtungs-Assistent für das erste Admin-Konto.

Weitere Befehle:

```bash
pnpm build             # Frontend und Backend bauen; danach liefert «node backend/dist/main.js» alles auf Port 8080 aus
pnpm test              # Unit-Tests
pnpm typecheck         # TypeScript-Prüfung beider Pakete
pnpm db:generate       # Migration aus Änderungen an backend/src/db/schema.ts erzeugen
```

### Smoke-Test

`backend/test/smoke.mjs` prüft den ganzen Ablauf (Einrichtung, Mail-Eingang, Antworten, Typwechsel, Board, Ablehnen, Rechte, Checklisten, Verknüpfungen, Duplikate, Portal, Regeln, Textbausteine, Auswertungen …)
gegen eine laufende Instanz mit **leerer** Datenbank und einem lokalen Testmailserver. Die Schritte stehen nach Bereichen in
`backend/test/smoke/` (gemeinsame Teile in `lib.mjs`); schlägt ein Schritt fehl, laufen die übrigen weiter, am Ende stehen
die fehlgeschlagenen Schritte (Exit-Code 1). Ist `SMOKE_DATABASE_URL` auf die Datenbank der Test-Instanz gesetzt, prüft er
auch Zeitabhängiges (zeitgesteuerte Regeln, Hinweis bei gestörtem Mail-Abruf) mit zurückgestellter Zeit, sonst wird dieser
Teil übersprungen:

```bash
docker run -d --name patchwork-greenmail -p 13025:3025 -p 13143:3143 -e "GREENMAIL_OPTS=-Dgreenmail.setup.test.smtp -Dgreenmail.setup.test.imap -Dgreenmail.hostname=0.0.0.0 -Dgreenmail.auth.disabled" greenmail/standalone:2.1.3
```

```bash
pnpm --filter backend test:smoke
```

**Auf dem Docker-Server:** [deploy/test-stack.yml](deploy/test-stack.yml) startet als vorübergehender Portainer-Stack eine
Test-Instanz mit leerer Datenbank, GreenMail, OpenLDAP und Samba-AD. Die Testskripte holt er aus dem Repo (Variable
`TEST_REF`), der Ablauf für Smoke-, LDAP- und AD-Test steht in der Datei. Danach den Stack samt Volumes entfernen.

### Betriebsskripte (`ops/`)

PowerShell-Skripte (Windows PowerShell 5.1), die über die Portainer-API auf dem Docker-Server arbeiten; auf dem eigenen
Rechner läuft dabei nichts ausser den Skripten. Einmalig `ops/config.example.ps1` nach `ops/config.ps1` kopieren und
Portainer-Adresse, Umgebung, Stack der Produktion und Adresse von Patchwork eintragen; das Access Token von Portainer gehört
in die dort genannte Datei. Beides steht nicht im Repo, Ausgaben (Bildschirmfotos, Protokolle) landen in `ops/out/`.

| Skript | Zweck |
| --- | --- |
| `build-test.ps1` | Image `patchwork:dev` aus dem Arbeitsstand bauen, Test-Stack damit ausrollen, alte Images aufräumen, Smoke-Test und Prüfung im Browser (`ops/ui/ui-check.mjs`, Bilder in `ops/out/shots`) |
| `all-tests.ps1` | wie `build-test.ps1`, danach LDAP- und AD-Tests (`ldap-ad-test.ps1`) |
| `smoke.ps1 [-Upload]` | nur den Smoke-Test erneut, mit frischer Datenbank (`-Upload`: Testskripte aus dem Arbeitsstand) |
| `browser-check.ps1` | nur die Prüfung im Browser (Playwright in einem vorübergehenden Container) |
| `update-test.ps1` | Migrationen prüfen: veröffentlichte Version mit Testdaten, dann Update auf den Arbeitsstand |
| `deploy.ps1 -Sha <commit> [-Dump]` | nach erfolgreichem GitHub-Actions-Lauf die Produktion neu ausrollen und prüfen |
| `remove-test-stack.ps1` | Test-Stack samt Volumes und Test-Images entfernen |
| `cleanup-images.ps1` | ungenutzte Images früherer Builds entfernen, damit die Platte nicht vollläuft |

### LDAP-Tests

Beide Tests speichern LDAP-Einstellungen. Sie brechen ab, wenn die Instanz schon echte LDAP-Einstellungen hat, und gehören
deshalb gegen eine **separate Test-Instanz** mit eigener Datenbank, z.B.:

```bash
docker run -d --name patchwork-testdb -p 15432:5432 -e POSTGRES_USER=patchwork -e POSTGRES_PASSWORD=patchwork -e POSTGRES_DB=patchwork postgres:17-alpine
```

Die Test-Instanz dann mit `DATABASE_URL=postgres://patchwork:patchwork@localhost:15432/patchwork`, `PORT=18081` und
`MAIL_POLLING=false` starten.

**OpenLDAP** (`backend/test/ldap-smoke.mjs`): Testdaten aus `backend/test/ldap-seed.ldif` (Benutzer `lena` = IT,
`otto` = Admin, `sam` = Standard, `nomail` ohne E-Mail).

```bash
docker run -d --name patchwork-ldap -p 10389:389 -e LDAP_ORGANISATION=Test -e LDAP_DOMAIN=test.local -e LDAP_ADMIN_PASSWORD=admin-pw osixia/openldap:1.5.0
```

```bash
docker exec -i patchwork-ldap ldapadd -x -H ldap://localhost -D cn=admin,dc=test,dc=local -w admin-pw < backend/test/ldap-seed.ldif
```

```bash
node backend/test/ldap-smoke.mjs http://localhost:18081 <admin-email> <admin-passwort>
```

**Active Directory** (`backend/test/ad-smoke.mjs`): gegen einen Samba-AD-Testserver (`smblds/smblds`), der sich wie ein
Domain Controller mit LDAP-Signierungspflicht verhält. `backend/test/ad-setup.sh` richtet ihn ein: Container
`patchwork-ad`, eigene Test-CA mit Zertifikat für `localhost`, Testkonten und Gruppen. Voraussetzungen sind Docker,
OpenSSL und Bash (unter Windows Git Bash).

```bash
bash backend/test/ad-setup.sh ./ad-test-tls
```

```bash
node backend/test/ad-smoke.mjs http://localhost:18081 <admin-email> <admin-passwort> ./ad-test-tls/ca.pem
```

## LDAP mit Active Directory

Domain Controller verlangen heute meist **LDAP-Signierung**, ab Windows Server 2025 ist das Standard. Patchwork meldet sich
mit Benutzername und Passwort an (Simple Bind). Das geht dann nur über eine **verschlüsselte Verbindung**:

- **STARTTLS** (empfohlen): weiterhin `ldap://dc.firma.local` auf Port 389, Verbindung wird verschlüsselt.
- **LDAPS**: `ldaps://dc.firma.local` auf Port 636.

Beides braucht ein **Zertifikat auf dem Domain Controller**, ausgestellt auf seinen vollständigen Namen, mit
Verwendungszweck «Serverauthentifizierung». Fehlt es, meldet die Diagnose «Für LDAP ist kein Zertifikat installiert».

- **Mit Windows-Zertifizierungsstelle (AD CS):** Der DC erhält über die Vorlage «Domänencontrollerauthentifizierung» bzw.
  «Kerberos-Authentifizierung» meist automatisch ein Zertifikat (prüfen in `certlm.msc` → Eigene Zertifikate). In Patchwork
  unter «CA-Zertifikat» das Stammzertifikat der Zertifizierungsstelle hinterlegen.
- **Ohne Zertifizierungsstelle:** Auf dem DC ein eigenes Zertifikat erzeugen und ihm selbst vertrauen (PowerShell als
  Administrator, Namen anpassen):

  ```powershell
  $cert = New-SelfSignedCertificate -DnsName "dc01.firma.local","dc01" -CertStoreLocation Cert:\LocalMachine\My -KeyUsage DigitalSignature,KeyEncipherment -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.1") -NotAfter (Get-Date).AddYears(5)
  Export-Certificate -Cert $cert -FilePath C:\dc01-ldap.cer
  Import-Certificate -FilePath C:\dc01-ldap.cer -CertStoreLocation Cert:\LocalMachine\Root
  ```

  Danach den Dienst «Active Directory-Domänendienste» neu starten oder den DC neu starten (Wartungsfenster). In Patchwork
  die Datei `dc01-ldap.cer` unter «CA-Zertifikat» laden.

Das Dienstkonto kann als `benutzer@domäne`, `DOMÄNE\benutzer` oder vollständiger DN angegeben werden. Die Vorlage
«Active Directory» setzt Benutzerfilter, Attribute und verschachtelte Gruppen passend.

## Betrieb mit Docker

Das Image enthält Front- und Backend. Daten (Anhänge, Logo, Originalmails) liegen im Volume `/data`.

**Fertiges Image:** GitHub Actions ([.github/workflows/image.yml](.github/workflows/image.yml)) prüft bei jedem Push auf
`main` Typen und Unit-Tests und legt danach das Image in der GitHub Container Registry ab: `ghcr.io/lucakuehne/patchwork:latest`,
dazu `sha-<commit>` für jeden Commit und `1.2.3` für ein Git-Tag `v1.2.3`.

**Mit Portainer:** Stack aus dem Git-Repository mit dem Compose-Pfad `deploy/portainer.yml` anlegen. Er enthält Patchwork
und eine eigene PostgreSQL und holt das fertige Image, gebaut wird nichts. Die nötigen Variablen (`APP_SECRET`,
`POSTGRES_PASSWORD`, `PUBLIC_URL`, optional `PATCHWORK_PORT`) sind in der Datei beschrieben. Aktualisieren mit
«Pull and redeploy» und «Re-pull image».

**Mit eigenem Datenbank-Container** (Profil `db`):

```bash
docker compose --profile db up -d
```

**Mit externer Datenbank:** `DATABASE_URL` setzen, dann ohne Profil starten:

```bash
docker compose up -d
```

Für eine PostgreSQL auf dem Docker-Host (Dev-Betrieb) lautet die Adresse z.B.
`postgres://patchwork:patchwork@host.docker.internal:5432/patchwork`.

> Achtung: Compose liest die `.env` im selben Verzeichnis. Die Entwicklungs-`.env` enthält `localhost` als Datenbank-Host, was im Container nicht funktioniert. Für Docker eine eigene `.env` mit passender `DATABASE_URL` verwenden oder die Variable weglassen (dann gilt der Datenbank-Container).

### Umgebungsvariablen

| Variable | Bedeutung | Standard |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL-Verbindung | – (Compose: Container `db`) |
| `APP_SECRET` | Schlüssel für gespeicherte Passwörter (≥ 32 Zeichen, nach dem ersten Start nicht mehr ändern) | – |
| `PUBLIC_URL` | Öffentliche Adresse, für Links in Mails; bei `https://` werden Cookies als `Secure` gesetzt | `http://localhost:8080` |
| `PORT` | Port des Webservers (HTTP) | `8080` |
| `HTTPS_PORT` | Port für HTTPS, aktiv sobald unter Verwaltung → HTTPS ein Zertifikat eingerichtet ist | `8443` |
| `DATA_DIR` | Ablage für Dateien | `./data` (Container: `/data`) |
| `MAIL_POLLING` | Abruf jede Minute ein/aus (für Tests; im Betrieb unter Verwaltung → Postfächer schalten) | `true` |

Mailserver, Name und Logo werden in der Oberfläche unter **Verwaltung** eingerichtet, nicht im Code.
Ohne eigenes Logo zeigen Kopfzeile, Portal und Anmeldeseite das Patchwork-Logo (`frontend/public/logo.svg`, Signet und
Schriftzug, auf schmalen Bildschirmen nur das Signet), der Browser-Tab das Signet (`frontend/public/favicon.svg`). Ein
eigenes Logo ersetzt beides in der Oberfläche. Der Name erscheint im Browser-Tab, in Auswertungen und als Absender von
Mails, wenn das Postfach keinen Namen hat.

### HTTPS

Patchwork liefert HTTPS selbst aus, ohne Reverse Proxy. Eingerichtet wird es unter **Verwaltung → HTTPS**:

1. **Anforderung erstellen:** Patchwork erzeugt Schlüssel (RSA 2048) und Zertifikatsanforderung (CSR) für die angegebenen
   Namen. Der Schlüssel liegt unter `DATA_DIR/tls` und verlässt den Server nicht.
2. **Signieren lassen**, z.B. von der Zertifizierungsstelle des Active Directory (AD CS):
   `certreq -submit -attrib "CertificateTemplate:WebServer" patchwork.csr patchwork.cer`. Die Anleitung steht auf der Seite.
3. **Zertifikat hochladen** (.cer/.crt/.pem als Base64 oder DER, Ketten als .p7b). Patchwork prüft, ob es zum Schlüssel
   passt und für Webserver ausgestellt ist, und übernimmt es ohne Neustart. Zwischenzertifikate gehen mit, die Wurzel nicht.
4. `PUBLIC_URL` auf `https://…` umstellen. Dann leitet Patchwork Aufrufe über `http://` auf `https://` um, setzt Cookies
   nur noch verschlüsselt und die Microsoft-Anmeldung kehrt direkt zu Patchwork zurück.

Im Container lauscht HTTPS auf `HTTPS_PORT` (8443), die Stack-Dateien veröffentlichen ihn auf dem Server als 443
(`PATCHWORK_HTTPS_PORT`). Ab 30 Tagen vor Ablauf sehen Admins oben einen Hinweis. Zum Erneuern auf derselben Seite eine
neue Anforderung erstellen; das bisherige Zertifikat bleibt aktiv, bis das neue hochgeladen ist.

### Microsoft 365

Postfächer in Microsoft 365 meldet man mit einem Microsoft-Konto an (OAuth 2.0, delegierte Rechte, ohne Client Secret).
Abruf und Versand laufen über Microsoft Graph, IMAP und SMTP AUTH braucht es dafür nicht:

1. **Einmalig für die ganze Instanz:** eine App-Registrierung in Entra ID. Die Anleitung steht in Patchwork unter
   Verwaltung → Postfächer → Microsoft 365 → «Einrichten»: einzelner Mandant, Umleitungs-URI «Öffentlicher Client/nativ»
   mit `https://login.microsoftonline.com/common/oauth2/nativeclient`, «Öffentliche Clientflows zulassen», delegierte Rechte
   unter Microsoft Graph `Mail.ReadWrite`, `Mail.Send`, `User.Read`, `offline_access`, `openid` und `profile` (für
   freigegebene Postfächer mit einem anderen angemeldeten Konto zusätzlich `Mail.ReadWrite.Shared` und `Mail.Send.Shared`),
   Administratorzustimmung. Am Schluss die Anwendungs-ID dort eintragen. Patchwork fordert genau die eingetragenen Rechte an
   (`https://graph.microsoft.com/.default`).
2. **Pro Postfach:** Vorlage «Microsoft 365» wählen, speichern und «Mit Microsoft anmelden». Standard ist die Anmeldung im
   Browser (Autorisierungscode mit PKCE): Patchwork öffnet die Anmeldeseite von Microsoft in einem neuen Tab. Mit HTTPS
   kehrt der Tab danach direkt zu Patchwork zurück; dafür braucht die App-Registrierung bei «Mobile- und
   Desktopanwendungen» zusätzlich die Umleitungs-URI `https://<Patchwork>/api/microsoft/callback` (steht in der Anleitung
   in Patchwork). Ohne HTTPS, oder mit «Stattdessen Adresse einfügen», fügt man die Adresse der leeren Seite in Patchwork
   ein. Alternativ «Stattdessen mit Code anmelden» (Gerätecode), sofern der Tenant das nicht per bedingtem Zugriff sperrt. Anmelden kann sich das Konto des Postfachs oder ein Konto mit Vollzugriff
   (bei einem freigegebenen Postfach zusätzlich «Senden als»). Den Tenant ermittelt Patchwork aus der Mail-Domain.
3. Den Ordner wählt man nach der Anmeldung beim Postfach aus der Liste der Ordner; Patchwork merkt sich dessen ID, ein
   Umbenennen stört also nicht.
4. Patchwork liest nur: Mails bleiben ungelesen, nichts wird verschoben oder gelöscht. Abgeholt wird über die
   Delta-Abfrage des Ordners: jede Mail, die neu im Ordner liegt und ab «Mails abholen ab» eingegangen ist
   (`receivedDateTime`), auch wenn sie erst später hineinverschoben wurde. Versendet wird die fertige Mail im MIME-Format
   (`sendMail`), sie landet in «Gesendete Elemente». Mails über 3 MB gehen über einen Entwurf mit einzeln hochgeladenen
   Anhängen; dafür braucht es `Mail.ReadWrite`.

Unter «Erweitert» bleibt der App-Zugriff ohne
angemeldetes Konto möglich (Client Credentials: `IMAP.AccessAsApp`, `SMTP.SendAsApp`, Service Principal in Exchange
Online, Client Secret). Anleitung von Microsoft:
<https://learn.microsoft.com/en-us/exchange/client-developer/legacy-protocols/how-to-authenticate-an-imap-pop-smtp-application-by-using-oauth>

## Projektstruktur

```
backend/
  src/auth/        Anmeldung (lokal, LDAP), Sitzungen, Einrichtung
  src/items/       Vorgänge: Ansichten, Typwechsel, Status, Timeline
  src/mail/        Postfächer, Abruf und Versand (IMAP/SMTP, Microsoft Graph), Benachrichtigungen
  src/statuses/    Status pro Typ, Ziel-Status und Ablauf
  src/tls/         HTTPS: Zertifikatsanforderung, Zertifikat, Server
  src/db/          Schema und Migrationen (drizzle/)
  test/smoke.mjs   End-to-End-Test (Bereiche in test/smoke/), dazu LDAP- und AD-Tests
frontend/
  src/views/       Seiten (Eingang, Störungen, Aufgaben, Detail, Einstellungen, Verwaltung)
  src/components/  Bausteine (Tabelle, Timeline, Dialoge)
deploy/            Portainer-Stacks für Produktion und Tests
ops/               Betriebsskripte (Build, Tests und Rollout auf dem Docker-Server)
docs/              Entscheidungen
```

**Namen:** Bezeichner, Datenbank, API, Migrationen und Dateinamen englisch; Kommentare, Oberfläche, Commits und Dokumente
deutsch (Schweizer Rechtschreibung, Anrede per du).
