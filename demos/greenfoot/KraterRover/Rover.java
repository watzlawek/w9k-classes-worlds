import greenfoot.*;  // (World, Actor, GreenfootImage, Greenfoot und MouseInfo)

/**
 * Ein Rover, der den Krater erkundet.
 *
 * Unten stehen seine Befehle: fahren, drehen, Hügel und Gestein erkennen, Proben analysieren und Marken setzen.
 * Du programmierst ihn in der Methode act().
 *
 * @author Klaus-Peter Watzlawek (W9K Worlds)
 * @version 1.0
 */
public class Rover extends Actor
{
    private int proben = 0;   // Anzahl der analysierten Gesteinsproben

    /**
     * Was der Rover bei jedem Act-Schritt tut. Hier schreibst du dein Programm.
     */
    public void act()
    {

    }

    // ------------------------------------------------------------------
    //  Befehle des Rovers
    // ------------------------------------------------------------------

    /**
     * Wird aufgerufen, sobald der Rover im Krater steht.
     */
    protected void addedToWorld(World welt)
    {
        melde("Rover gelandet. Warte auf Befehle.");
    }

    /**
     * Fährt ein Feld in Blickrichtung – aber nicht auf einen Hügel, nicht aus dem Krater
     * und nicht in den Funkstreifen (Zeile 0).
     */
    public void fahre()
    {
        int x = zielX(getRotation());
        int y = zielY(getRotation());
        if (!imKrater(x, y)) {
            melde("Halt! Hier endet der Krater.");
        }
        else if (huegelAuf(x, y)) {
            melde("Halt! Vor mir liegt ein Hügel.");
        }
        else {
            setLocation(x, y);
            Greenfoot.delay(1);
        }
    }

    /**
     * Dreht den Rover um 90 Grad: richtung ist "links" oder "rechts".
     */
    public void drehe(String richtung)
    {
        if (richtung.equals("links")) {
            setRotation(getRotation() - 90);
            Greenfoot.delay(1);
        }
        else if (richtung.equals("rechts")) {
            setRotation(getRotation() + 90);
            Greenfoot.delay(1);
        }
        else {
            melde("Unbekannte Richtung: " + richtung + " (erlaubt: links, rechts)");
        }
    }

    /**
     * Liegt in der angegebenen Richtung direkt neben dem Rover ein Hügel?
     * richtung ist "vorne", "links" oder "rechts".
     */
    public boolean huegelVorhanden(String richtung)
    {
        int winkel;
        if (richtung.equals("vorne")) {
            winkel = getRotation();
        }
        else if (richtung.equals("links")) {
            winkel = getRotation() - 90;
        }
        else if (richtung.equals("rechts")) {
            winkel = getRotation() + 90;
        }
        else {
            melde("Unbekannte Richtung: " + richtung + " (erlaubt: vorne, links, rechts)");
            return false;
        }
        return huegelAuf(zielX(winkel), zielY(winkel));
    }

    /**
     * Liegt auf dem Feld des Rovers eine Gesteinsprobe?
     */
    public boolean gesteinVorhanden()
    {
        return getOneObjectAtOffset(0, 0, Gestein.class) != null;
    }

    /**
     * Analysiert die Gesteinsprobe auf dem eigenen Feld, meldet Gesteinsart und Wassergehalt
     * und nimmt die Probe an Bord (sie verschwindet aus dem Krater).
     */
    public void analysiereGestein()
    {
        Gestein probe = (Gestein) getOneObjectAtOffset(0, 0, Gestein.class);
        if (probe == null) {
            melde("Hier liegt keine Gesteinsprobe.");
            return;
        }
        proben = proben + 1;
        String prozent = ("" + probe.getWassergehalt()).replace(".", ",");
        melde("Probe " + proben + ": " + probe.getArt() + ", Wassergehalt " + prozent + " %");
        getWorld().removeObject(probe);
        Greenfoot.delay(1);
    }

    /**
     * Setzt eine Marke auf das eigene Feld (falls dort noch keine liegt).
     */
    public void setzeMarke()
    {
        if (!markeVorhanden()) {
            getWorld().addObject(new Marke(), getX(), getY());
        }
    }

    /**
     * Liegt auf dem Feld des Rovers eine Marke?
     */
    public boolean markeVorhanden()
    {
        return getOneObjectAtOffset(0, 0, Marke.class) != null;
    }

    /**
     * Entfernt die Marke auf dem eigenen Feld (falls dort eine liegt).
     */
    public void entferneMarke()
    {
        Actor marke = getOneObjectAtOffset(0, 0, Marke.class);
        if (marke != null) {
            getWorld().removeObject(marke);
        }
    }

    /**
     * Wie viele Gesteinsproben hat der Rover schon analysiert?
     */
    public int getProben()
    {
        return proben;
    }

    /**
     * Zeigt einen Text im Funkstreifen (oberste Zeile) an.
     */
    public void melde(String text)
    {
        World welt = getWorld();
        if (welt != null) {
            welt.showText(text, welt.getWidth() / 2, 0);
        }
    }

    // ------------------------------------------------------------------
    //  Hilfsmethoden
    // ------------------------------------------------------------------

    /** x-Koordinate des Nachbarfelds in Richtung winkel (0 = rechts, 90 = unten, 180 = links, 270 = oben) */
    private int zielX(int winkel)
    {
        int w = ((winkel % 360) + 360) % 360;
        if (w == 0) return getX() + 1;
        if (w == 180) return getX() - 1;
        return getX();
    }

    /** y-Koordinate des Nachbarfelds in Richtung winkel */
    private int zielY(int winkel)
    {
        int w = ((winkel % 360) + 360) % 360;
        if (w == 90) return getY() + 1;
        if (w == 270) return getY() - 1;
        return getY();
    }

    /** Gehört das Feld zum befahrbaren Krater (also nicht Rand und nicht Funkstreifen)? */
    private boolean imKrater(int x, int y)
    {
        World welt = getWorld();
        return x >= 0 && x < welt.getWidth() && y >= 1 && y < welt.getHeight();
    }

    /** Liegt auf dem Feld (x|y) ein Hügel? */
    private boolean huegelAuf(int x, int y)
    {
        return !getWorld().getObjectsAt(x, y, Huegel.class).isEmpty();
    }
}
