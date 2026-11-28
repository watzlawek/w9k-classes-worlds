import greenfoot.*;  // (World, Actor, GreenfootImage, Greenfoot and MouseInfo)

/**
 * Eine Welt, in der Wombats Blätter fressen.
 * 
 * @author Michael Kölling (Original), W9K-Worlds-Portierung
 * @version 2.0
 */
public class WombatWorld extends World
{
    /**
     * Erzeugt eine neue Welt mit 8x8 Zellen zu je 60x60 Pixeln.
     */
    public WombatWorld() 
    {
        super(8, 8, 60);        
        setPaintOrder(Wombat.class, Leaf.class);
        populate();
        randomLeaves(12);
    }

    /**
     * Bevölkert die Welt mit einigen Wombats.
     */
    public void populate()
    {
        Wombat w1 = new Wombat();
        addObject(w1, 3, 3);

        Wombat w2 = new Wombat();
        addObject(w2, 1, 7);
    }

    /**
     * Legt eine bestimmte Anzahl Blätter an zufällige Stellen.
     */
    public void randomLeaves(int howMany)
    {
        for (int i = 0; i < howMany; i++) {
            Leaf leaf = new Leaf();
            int x = Greenfoot.getRandomNumber(getWidth());
            int y = Greenfoot.getRandomNumber(getHeight());
            addObject(leaf, x, y);
        }
    }
}
