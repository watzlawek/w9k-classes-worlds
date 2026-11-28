import javax.swing.*;
import java.awt.*;

/**
 * Grafische Oberflaeche fuer einen ChatCatz-Benutzer.
 * Oben: Einloggen/Registrieren/Abmelden. Mitte: Verlauf. Rechts: wer ist online.
 * Unten: Nachricht schreiben - an alle oder privat an den rechts ausgewaehlten Benutzer.
 *
 * Nachrichten vom Server kommen in einem anderen Thread an (Client). Aenderungen an
 * der Oberflaeche werden deshalb mit SwingUtilities.invokeLater an Swing uebergeben.
 *
 * @author WK
 * @version 2026-10-10
 */
public class ChatFenster extends JFrame implements ChatAnzeige
{
    private static final String ALLE = "(an alle)";

    private String serverIP;
    private int serverPort;
    private ChatCatzClient client;

    private JTextField nameFeld;
    private JPasswordField passwortFeld;
    private JButton loginKnopf;
    private JButton registrierenKnopf;
    private JButton abmeldenKnopf;
    private JLabel statusLabel;
    private JTextArea verlauf;
    private DefaultListModel<String> onlineModell;
    private JList<String> onlineListe;
    private JTextField eingabe;
    private JButton sendenKnopf;

    /**
     * @param pServerIP   Adresse des Servers, z. B. "localhost"
     * @param pServerPort Port des Servers, z. B. 8080
     * @param pName       Vorschlag fuer den Benutzernamen (darf leer sein)
     * @param pX          Position des Fensters
     * @param pY          Position des Fensters
     */
    public ChatFenster(String pServerIP, int pServerPort, String pName, int pX, int pY)
    {
        super("ChatCatz");
        serverIP = pServerIP;
        serverPort = pServerPort;

        // --- oben: Anmeldung
        nameFeld = new JTextField(pName, 8);
        passwortFeld = new JPasswordField(6);
        loginKnopf = new JButton("Einloggen");
        registrierenKnopf = new JButton("Registrieren");
        abmeldenKnopf = new JButton("Abmelden");
        JPanel oben = new JPanel(new FlowLayout(FlowLayout.LEFT));
        oben.add(new JLabel("Name:"));
        oben.add(nameFeld);
        oben.add(new JLabel("Passwort:"));
        oben.add(passwortFeld);
        oben.add(loginKnopf);
        oben.add(registrierenKnopf);
        oben.add(abmeldenKnopf);

        // --- Mitte: Verlauf, rechts: online
        verlauf = new JTextArea(14, 30);
        verlauf.setEditable(false);
        verlauf.setLineWrap(true);
        onlineModell = new DefaultListModel<String>();
        onlineListe = new JList<String>(onlineModell);
        JPanel rechts = new JPanel(new BorderLayout());
        rechts.add(new JLabel("Online:"), BorderLayout.NORTH);
        rechts.add(new JScrollPane(onlineListe), BorderLayout.CENTER);
        rechts.setPreferredSize(new Dimension(120, 200));

        // --- unten: Eingabe
        statusLabel = new JLabel("Nicht verbunden");
        eingabe = new JTextField(24);
        sendenKnopf = new JButton("Senden");
        JPanel zeile = new JPanel(new BorderLayout());
        zeile.add(eingabe, BorderLayout.CENTER);
        zeile.add(sendenKnopf, BorderLayout.EAST);
        JPanel unten = new JPanel(new BorderLayout());
        unten.add(zeile, BorderLayout.CENTER);
        unten.add(statusLabel, BorderLayout.SOUTH);

        setLayout(new BorderLayout());
        add(oben, BorderLayout.NORTH);
        add(new JScrollPane(verlauf), BorderLayout.CENTER);
        add(rechts, BorderLayout.EAST);
        add(unten, BorderLayout.SOUTH);

        // --- Ereignisse
        loginKnopf.addActionListener(e -> einloggen());
        passwortFeld.addActionListener(e -> einloggen());
        registrierenKnopf.addActionListener(e -> registrieren());
        abmeldenKnopf.addActionListener(e -> abmelden());
        sendenKnopf.addActionListener(e -> senden());
        eingabe.addActionListener(e -> senden());

        setzeEingeloggt(false);
        setDefaultCloseOperation(JFrame.DISPOSE_ON_CLOSE);
        setSize(560, 380);
        setLocation(pX, pY);
        setVisible(true);
    }

    // ------------------------------------------------------------------ Aktionen

    /** Verbindung bei Bedarf aufbauen; true, wenn verbunden */
    private boolean verbinden()
    {
        if (client != null && client.isConnected())
        {
            return true;
        }
        client = new ChatCatzClient(serverIP, serverPort, this);
        if (!client.isConnected())
        {
            statusLabel.setText("Server " + serverIP + ":" + serverPort + " nicht erreichbar");
            return false;
        }
        return true;
    }

    private void einloggen()
    {
        String name = nameFeld.getText().trim();
        String passwort = String.valueOf(passwortFeld.getPassword());
        if (name.isEmpty() || passwort.isEmpty())
        {
            statusLabel.setText("Bitte Name und Passwort eingeben");
            return;
        }
        if (verbinden())
        {
            statusLabel.setText("Melde an ...");
            client.einloggen(name, passwort);
        }
    }

    private void registrieren()
    {
        String name = nameFeld.getText().trim();
        String passwort = String.valueOf(passwortFeld.getPassword());
        if (verbinden())
        {
            client.registrieren(name, passwort);
        }
    }

    private void abmelden()
    {
        if (client != null)
        {
            client.abmelden();
        }
    }

    private void senden()
    {
        String text = eingabe.getText().trim();
        if (text.isEmpty() || client == null || !client.istEingeloggt())
        {
            return;
        }
        String empfaenger = onlineListe.getSelectedValue();
        if (empfaenger == null || empfaenger.equals(ALLE))
        {
            client.sendeAnAlle(text);
        }
        else
        {
            client.sendePrivat(empfaenger, text);
            verlauf.append("Ich an " + empfaenger + " (privat): " + text + "\n");
        }
        eingabe.setText("");
    }

    private void setzeEingeloggt(boolean pEingeloggt)
    {
        loginKnopf.setEnabled(!pEingeloggt);
        registrierenKnopf.setEnabled(!pEingeloggt);
        nameFeld.setEditable(!pEingeloggt);
        passwortFeld.setEditable(!pEingeloggt);
        abmeldenKnopf.setEnabled(pEingeloggt);
        eingabe.setEditable(pEingeloggt);
        sendenKnopf.setEnabled(pEingeloggt);
        if (!pEingeloggt)
        {
            onlineModell.clear();
        }
    }

    // ------------------------------------------------------------------ ChatAnzeige (Aufrufe kommen aus dem Client-Thread)

    public void eingeloggt(boolean pErfolg, String pText)
    {
        SwingUtilities.invokeLater(() -> {
            setzeEingeloggt(pErfolg);
            statusLabel.setText(pText);
            if (pErfolg)
            {
                setTitle("ChatCatz - " + client.gibName());
                passwortFeld.setText("");
            }
            else
            {
                setTitle("ChatCatz");
            }
        });
    }

    public void zeigeNachricht(String pVon, String pText, boolean pPrivat)
    {
        SwingUtilities.invokeLater(() -> verlauf.append(pVon + (pPrivat ? " (privat)" : "") + ": " + pText + "\n"));
    }

    public void zeigeInfo(String pText)
    {
        SwingUtilities.invokeLater(() -> verlauf.append("* " + pText + "\n"));
    }

    public void zeigeFehler(String pText)
    {
        SwingUtilities.invokeLater(() -> statusLabel.setText("Fehler: " + pText));
    }

    public void aktualisiereBenutzer(String[] pNamen)
    {
        SwingUtilities.invokeLater(() -> {
            String auswahl = onlineListe.getSelectedValue();
            onlineModell.clear();
            onlineModell.addElement(ALLE);
            for (String n : pNamen)
            {
                if (client == null || !n.equals(client.gibName()))
                {
                    onlineModell.addElement(n);
                }
            }
            if (auswahl != null && onlineModell.contains(auswahl))
            {
                onlineListe.setSelectedValue(auswahl, true);
            }
            else
            {
                onlineListe.setSelectedIndex(0);
            }
        });
    }
}
