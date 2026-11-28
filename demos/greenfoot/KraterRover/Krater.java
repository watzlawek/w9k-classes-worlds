import greenfoot.*;  // (World, Actor, GreenfootImage, Greenfoot und MouseInfo)

/**
 * Der Krater: 16 x 12 Felder zu je 50 Pixeln.
 * Die oberste Zeile (y = 0) ist der Funkstreifen: Dort erscheinen die Meldungen des Rovers,
 * dorthin kann er nicht fahren.
 *
 * @author Klaus-Peter Watzlawek (W9K Worlds)
 * @version 1.0
 */
public class Krater extends World
{
    /**
     * Erzeugt den Krater mit einem Rover, Hügeln und Gesteinsproben.
     */
    public Krater()
    {
        this(true);
    }

    /**
     * Erzeugt den Krater; mit aufstellen == false bleibt er leer.
     * Eigene Missionen (Unterklassen von Krater) rufen super(false) auf und setzen ihre Objekte selbst.
     */
    protected Krater(boolean aufstellen)
    {
        super(16, 12, 50);
        setPaintOrder(Rover.class, Marke.class, Gestein.class, Huegel.class);
        funkstreifenZeichnen();
        if (aufstellen) {
            aufstellen();
        }
    }

    /**
     * Färbt die oberste Zeile dunkel ein: Hier stehen die Meldungen.
     */
    private void funkstreifenZeichnen()
    {
        GreenfootImage bild = getBackground();
        bild.setColor(new Color(36, 32, 44));
        bild.fillRect(0, 0, getWidth() * getCellSize(), getCellSize());
        bild.setColor(new Color(240, 150, 40));
        bild.fillRect(0, getCellSize() - 3, getWidth() * getCellSize(), 3);
    }

    /**
     * Die Startaufstellung des Beispiels.
     */
    private void aufstellen()
    {
        addObject(new Rover(), 1, 5);

        addObject(new Huegel(), 4, 7);
        addObject(new Huegel(), 7, 3);
        addObject(new Huegel(), 7, 4);
        addObject(new Huegel(), 10, 8);
        addObject(new Huegel(), 12, 2);
        addObject(new Huegel(), 3, 10);

        addObject(new Gestein(), 6, 5);
        addObject(new Gestein(), 9, 2);
        addObject(new Gestein(), 11, 6);
        addObject(new Gestein(), 13, 10);
        addObject(new Gestein(), 2, 8);
    }
}
