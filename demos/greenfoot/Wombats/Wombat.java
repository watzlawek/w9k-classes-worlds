import greenfoot.*;  // (World, Actor, GreenfootImage, Greenfoot and MouseInfo)
import java.util.List;

/**
 * Ein Wombat: bewegt sich geradeaus, frisst Blätter und dreht sich am Rand.
 * 
 * @author Michael Kölling (Original), W9K-Worlds-Portierung
 * @version 2.0
 */
public class Wombat extends Actor
{
    private static final int EAST = 0;
    private static final int WEST = 1;
    private static final int NORTH = 2;
    private static final int SOUTH = 3;

    private int direction;
    private int leavesEaten;

    public Wombat()
    {
        setDirection(EAST);
        leavesEaten = 0;
    }

    /**
     * Tu, was ein Wombat so tut: Blätter fressen, laufen oder sich drehen.
     */
    public void act()
    {
        if (foundLeaf()) {
            eatLeaf();
        }
        else if (canMove()) {
            move();
        }
        else {
            turnLeft();
        }
    }

    /**
     * Liegt an unserer Position ein Blatt?
     */
    public boolean foundLeaf()
    {
        Actor leaf = getOneObjectAtOffset(0, 0, Leaf.class);
        return leaf != null;
    }

    /**
     * Frisst ein Blatt an unserer Position (falls vorhanden).
     */
    public void eatLeaf()
    {
        Actor leaf = getOneObjectAtOffset(0, 0, Leaf.class);
        if (leaf != null) {
            getWorld().removeObject(leaf);
            leavesEaten = leavesEaten + 1;
            getWorld().showText("Blätter: " + leavesEaten, getX(), getY());
        }
    }

    /**
     * Bewegt sich eine Zelle in die aktuelle Richtung.
     */
    public void move()
    {
        if (!canMove()) {
            return;
        }
        switch (direction) {
            case SOUTH :
                setLocation(getX(), getY() + 1);
                break;
            case EAST :
                setLocation(getX() + 1, getY());
                break;
            case NORTH :
                setLocation(getX(), getY() - 1);
                break;
            case WEST :
                setLocation(getX() - 1, getY());
                break;
        }
    }

    /**
     * Können wir uns in die aktuelle Richtung bewegen?
     */
    public boolean canMove()
    {
        World myWorld = getWorld();
        int x = getX();
        int y = getY();
        switch (direction) {
            case SOUTH :
                y++;
                break;
            case EAST :
                x++;
                break;
            case NORTH :
                y--;
                break;
            case WEST :
                x--;
                break;
        }
        // Test für Rand der Welt
        if (x >= myWorld.getWidth() || y >= myWorld.getHeight()) {
            return false;
        }
        else if (x < 0 || y < 0) {
            return false;
        }
        return true;
    }

    /**
     * Dreht sich um 90 Grad nach links.
     */
    public void turnLeft()
    {
        switch (direction) {
            case SOUTH :
                setDirection(EAST);
                break;
            case EAST :
                setDirection(NORTH);
                break;
            case NORTH :
                setDirection(WEST);
                break;
            case WEST :
                setDirection(SOUTH);
                break;
        }
    }

    /**
     * Setzt die Richtung (EAST, WEST, NORTH, SOUTH).
     */
    public void setDirection(int direction)
    {
        if ((direction >= 0) && (direction <= 3)) {
            this.direction = direction;
        }
        else {
            return;
        }
        switch (direction) {
            case SOUTH :
                setRotation(90);
                break;
            case EAST :
                setRotation(0);
                break;
            case NORTH :
                setRotation(270);
                break;
            case WEST :
                setRotation(180);
                break;
        }
    }

    /**
     * Wie viele Blätter hat dieser Wombat gefressen?
     */
    public int getLeavesEaten()
    {
        return leavesEaten;
    }
}
