------------------------------------------------------------------------
PROJEKTBEZEICHNUNG: ChatCatz - ein Chat-Server mit Client und Oberfläche
PROJEKTZWECK:       Client-Server-Kommunikation mit den Netzklassen der
                    NRW-Abiturvorgaben (Server, Client, List) üben
VERSION oder DATUM: 2026-10-10
AUTOR(EN):          WK
------------------------------------------------------------------------

WIE IST DAS PROJEKT ZU STARTEN:
  * Chat ausprobieren: Rechtsklick auf ChatCatzDemo -> void main(String[] args).
    Es starten ein Server (Port 8080) und zwei Chatfenster.
    Benutzer: Klaus (Passwort 1234) und Ada (Passwort 5678).
    Im rechten Teil "(an alle)" oder einen Namen wählen -> Nachricht an alle
    oder privat. Mit "Registrieren" lassen sich weitere Konten anlegen.
  * Ohne Fenster testen: Rechtsklick auf Konsolentest -> main.
    Zwei Clients melden sich an, schreiben sich, melden sich ab; am Ende
    stehen vier Prüfungen (OK/FEHLER).
  * Eigene Versuche: ChatCatzServer über das Objektmenü erzeugen,
    registriereBenutzer(...) aufrufen, dann ChatFenster erzeugen.

KLASSEN:
  Server, Client, List   Vorgaben der NRW-Abiturmaterialien (QUA-LiS).
                         Server und Client sind abstrakt: Unterklassen
                         reagieren in processNewConnection, processMessage
                         und processClosingConnection.
  ChatCatzServer         setzt das Protokoll um, verwaltet Benutzerkonten.
  Benutzer, Miau         Fachklassen auf dem Server.
  ChatCatzClient         schickt Befehle, wertet Antworten aus.
  ChatAnzeige            Interface: was ein Client anzeigen muss.
  ChatFenster            Oberfläche (Swing), implementiert ChatAnzeige.
  KonsolenAnzeige        Ausgabe im Terminal, implementiert ChatAnzeige.
  ChatCatzDemo           startet Server + zwei Fenster.
  Konsolentest           Test ohne Oberfläche.

PROTOKOLL (eine Zeile pro Nachricht, Teile durch ":" getrennt):

  Client -> Server               Server -> Client
  -----------------------------  ------------------------------------------
  (Verbindung aufbauen)          INFO:Willkommen bei ChatCatz! ...
  LOGIN:name:passwort            +OK:LOGIN:name   oder  -ERR:grund
                                 an alle Eingeloggten: INFO:name ist online.
                                                       USERS:name1,name2,...
  REGISTER:name:passwort         +OK:REGISTER:name  oder  -ERR:grund
  MEOW:text                      an alle Eingeloggten: MEOW:absender:text
  MSG:empfänger:text             an den Empfänger: MSG:absender:text
                                 an den Absender:  +OK:MSG:empfänger
                                                   oder -ERR:... nicht online.
  USERS                          USERS:name1,name2,...
  LOGOUT                         +OK:LOGOUT, an alle: INFO:name ist offline.
  (Verbindung getrennt)          an alle: INFO:name ist offline.
  PURR:miauID                    Aufgabe (noch nicht umgesetzt)
  ADDFRIEND:name                 Aufgabe (noch nicht umgesetzt)

  Vor dem Einloggen beantwortet der Server alle anderen Befehle mit
  -ERR:Bitte zuerst einloggen.

WICHTIGE IDEEN:
  * Der Client wartet nie aktiv auf eine Antwort (keine while-Schleife um
    send). Antworten kommen nebenläufig in processMessage an.
  * Der Server bedient jede Verbindung in einem eigenen Thread. Die
    Methoden von ChatCatzServer, die die Benutzerliste durchlaufen, sind
    deshalb synchronized (die List hat nur EINEN "aktuellen" Eintrag).
  * Das Fenster ändert seine Anzeige über SwingUtilities.invokeLater,
    weil die Nachrichten in einem anderen Thread ankommen.
  * Korrektur in Server und Client: In den Vorgabeklassen wurde start()
    VOR "active = true" aufgerufen. Beginnt der neue Thread sofort, sieht
    er active == false und endet - dann kommen nie Nachrichten an
    (Wettlauf, trat beim Testen mit Java mehrfach auf).

AUFGABEN:
  1. PURR:miauID - bei einem Miau schnurren (jeder nur einmal). Der Autor
     erhält INFO:name schnurrt bei deinem Miau miauID. Dafür muss MEOW
     die ID mitschicken (z. B. MEOW:absender:id:text).
  2. ADDFRIEND:name - Freundesliste; Freunde werden benachrichtigt, wenn
     man online kommt.
  3. Im Fenster: Schnurr-Knopf und Freundesliste.
  4. Protokoll erweitern: Wer tippt gerade? (TYPING:name)
