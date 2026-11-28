/**
 * Der ChatCatz-Client: baut die Verbindung zum Server auf, schickt Befehle
 * nach dem ChatCatz-Protokoll und wertet die Antworten des Servers aus.
 * Was angezeigt wird, entscheidet die ChatAnzeige (Fenster oder Konsole).
 *
 * Antworten kommen nebenlaeufig an (Thread der Klasse Client) - deshalb wird
 * nach dem Senden nie aktiv auf eine Antwort gewartet. processMessage reagiert,
 * sobald eine Zeile ankommt.
 *
 * @author WK
 * @version 2026-10-10
 */
public class ChatCatzClient extends Client
{
    private ChatAnzeige anzeige;
    private String name;
    private boolean eingeloggt;

    public ChatCatzClient(String pServerIP, int pServerPort, ChatAnzeige pAnzeige)
    {
        super(pServerIP, pServerPort);
        anzeige = pAnzeige;
        eingeloggt = false;
    }

    // ------------------------------------------------------------------ Befehle an den Server

    public void einloggen(String pName, String pPasswort)
    {
        send("LOGIN:" + pName + ":" + pPasswort);
    }

    public void registrieren(String pName, String pPasswort)
    {
        send("REGISTER:" + pName + ":" + pPasswort);
    }

    /** Nachricht an alle (MEOW) */
    public void sendeAnAlle(String pText)
    {
        send("MEOW:" + pText);
    }

    /** private Nachricht an einen Benutzer (MSG) */
    public void sendePrivat(String pEmpfaenger, String pText)
    {
        send("MSG:" + pEmpfaenger + ":" + pText);
    }

    public void frageBenutzerAb()
    {
        send("USERS");
    }

    public void abmelden()
    {
        send("LOGOUT");
    }

    public boolean istEingeloggt()
    {
        return eingeloggt;
    }

    public String gibName()
    {
        return name;
    }

    // ------------------------------------------------------------------ Antworten des Servers

    @Override
    public void processMessage(String pMessage)
    {
        if (anzeige == null)
        {
            // kann passieren, wenn die erste Nachricht schon vor dem Ende des Konstruktors ankommt
            System.out.println("Client: " + pMessage);
            return;
        }
        String[] teile = pMessage.split(":", 3);
        String befehl = teile[0];
        if (befehl.equals("+OK") && teile.length >= 2)
        {
            if (teile[1].equals("LOGIN"))
            {
                eingeloggt = true;
                name = teile.length > 2 ? teile[2] : "";
                anzeige.eingeloggt(true, "Eingeloggt als " + name);
            }
            else if (teile[1].equals("LOGOUT"))
            {
                eingeloggt = false;
                anzeige.eingeloggt(false, "Abgemeldet");
            }
            else if (teile[1].equals("REGISTER"))
            {
                anzeige.zeigeInfo("Konto " + (teile.length > 2 ? teile[2] : "") + " angelegt - jetzt einloggen.");
            }
            // +OK:MSG bestaetigt nur die Zustellung
        }
        else if (befehl.equals("-ERR"))
        {
            String text = pMessage.substring(5);
            if (!eingeloggt)
            {
                anzeige.eingeloggt(false, text);
            }
            else
            {
                anzeige.zeigeFehler(text);
            }
        }
        else if (befehl.equals("MEOW") && teile.length == 3)
        {
            anzeige.zeigeNachricht(teile[1], teile[2], false);
        }
        else if (befehl.equals("MSG") && teile.length == 3)
        {
            anzeige.zeigeNachricht(teile[1], teile[2], true);
        }
        else if (befehl.equals("USERS"))
        {
            String liste = pMessage.substring(6);
            if (liste.isEmpty())
            {
                anzeige.aktualisiereBenutzer(new String[0]);
            }
            else
            {
                anzeige.aktualisiereBenutzer(liste.split(","));
            }
        }
        else if (befehl.equals("INFO"))
        {
            anzeige.zeigeInfo(pMessage.substring(5));
        }
        else
        {
            anzeige.zeigeInfo("(unbekannte Antwort) " + pMessage);
        }
    }
}
