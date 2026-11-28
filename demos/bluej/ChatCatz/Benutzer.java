/**
 * Ein Benutzerkonto auf dem ChatCatz-Server.
 * Der Server merkt sich, ueber welche Verbindung (IP und Port) der Benutzer
 * gerade eingeloggt ist.
 *
 * @author WK
 * @version 2026-10-10
 */
public class Benutzer
{
    private String name;
    private String passwort;

    // aktuelle Verbindung (nur gueltig, solange online)
    private boolean online;
    private String ip;
    private int port;

    private List<Miau> miaus;       // eigene Miaus
    private List<Benutzer> freunde; // fuer die Aufgabe ADDFRIEND

    public Benutzer(String pName, String pPasswort)
    {
        name = pName;
        passwort = pPasswort;
        online = false;
        miaus = new List<Miau>();
        freunde = new List<Benutzer>();
    }

    public String getName()
    {
        return name;
    }

    public boolean pruefePasswort(String pPasswort)
    {
        return passwort.equals(pPasswort);
    }

    public void anmelden(String pIP, int pPort)
    {
        ip = pIP;
        port = pPort;
        online = true;
    }

    public void abmelden()
    {
        online = false;
    }

    public boolean istOnline()
    {
        return online;
    }

    public boolean istVerbundenUeber(String pIP, int pPort)
    {
        return online && ip.equals(pIP) && port == pPort;
    }

    public String gibIP()
    {
        return ip;
    }

    public int gibPort()
    {
        return port;
    }

    public void fuegeMiauHinzu(Miau pMiau)
    {
        miaus.append(pMiau);
    }

    public List<Miau> gibMiaus()
    {
        return miaus;
    }

    public List<Benutzer> gibFreunde()
    {
        return freunde;
    }

    public String toString()
    {
        return name + (online ? " (online " + ip + ":" + port + ")" : " (offline)");
    }
}
