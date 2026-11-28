import greenfoot.*;  // (World, Actor, GreenfootImage, Greenfoot und MouseInfo)

/**
 * Eine Gesteinsprobe. Art und Wassergehalt werden beim Erzeugen zufällig festgelegt;
 * der Rover findet sie erst mit analysiereGestein() heraus.
 *
 * @author Klaus-Peter Watzlawek (W9K Worlds)
 * @version 1.0
 */
public class Gestein extends Actor
{
    private String art;
    private double wassergehalt;   // in Prozent, eine Nachkommastelle

    /**
     * Erzeugt eine zufällige Gesteinsprobe.
     */
    public Gestein()
    {
        int nr = Greenfoot.getRandomNumber(3);
        if (nr == 0) {
            art = "Basalt";
            setImage("basalt.png");
        }
        else if (nr == 1) {
            art = "Sandstein";
            setImage("sandstein.png");
        }
        else {
            art = "Tonstein";
            setImage("tonstein.png");
        }
        wassergehalt = Greenfoot.getRandomNumber(100) / 10.0;
    }

    /**
     * Die Gesteinsart: "Basalt", "Sandstein" oder "Tonstein".
     */
    public String getArt()
    {
        return art;
    }

    /**
     * Der Wassergehalt in Prozent (0.0 bis 9.9).
     */
    public double getWassergehalt()
    {
        return wassergehalt;
    }
}
