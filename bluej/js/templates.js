/* W9K Classes – Klassenvorlagen (nach bluej/lib/german/templates/newclass, BlueJ 6.0.1) */
(function () {
  'use strict';
  window.WG = window.WG || {};
  const head = (name) => `/**
 * Beschreiben Sie hier die Klasse ${name}.
 *
 * @author (Ihr Name)
 * @version (eine Versionsnummer oder ein Datum)
 */`;
  WG.BLUEJ_TEMPLATES = {
    stdclass: (name, sup) => `${head(name)}
public class ${name}${sup && sup !== 'Object' ? ' extends ' + sup : ''}
{
    // Instanzvariablen - ersetzen Sie das folgende Beispiel mit Ihren Variablen
    private int x;

    /**
     * Konstruktor für Objekte der Klasse ${name}
     */
    public ${name}()
    {
        // Instanzvariable initialisieren
        x = 0;
    }

    /**
     * Ein Beispiel einer Methode - ersetzen Sie diesen Kommentar mit Ihrem eigenen
     *
     * @param  y    ein Beispielparameter für eine Methode
     * @return      die Summe aus x und y
     */
    public int beispielMethode(int y)
    {
        // tragen Sie hier den Code ein
        return x + y;
    }
}
`,
    abstractclass: (name, sup) => `/**
 * Abstrakte Klasse ${name} - beschreiben Sie hier die Klasse.
 *
 * @author (Ihr Name)
 * @version (eine Versionsnummer oder ein Datum)
 */
public abstract class ${name}${sup && sup !== 'Object' ? ' extends ' + sup : ''}
{
    /**
     * Ein Beispiel für eine abstrakte Methode - ersetzen Sie diesen Kommentar mit Ihrem eigenen
     *
     * @param  y    ein Beispielparameter für eine Methode
     * @return      die Summe aus x und y
     */
    public abstract int beispielMethode(int y);
}
`,
    interface: (name) => `/**
 * Beschreiben Sie hier das Interface ${name}.
 *
 * @author (Ihr Name)
 * @version (eine Versionsnummer oder ein Datum)
 */
public interface ${name}
{
    /**
     * Ein Beispiel einer Methodenkopfzeile - ersetzen Sie diesen Kommentar mit Ihrem eigenen
     *
     * @param  y    ein Beispielparameter für eine Methode
     * @return      die Summe aus x und y
     */
    int beispielMethode(int y);
}
`,
    enum: (name) => `/**
 * Aufzählungsklasse ${name} - beschreiben Sie hier die Klasse.
 *
 * @author (Ihr Name)
 * @version (eine Versionsnummer oder ein Datum)
 */
public enum ${name}
{
    MONTAG, DIENSTAG, MITTWOCH, DONNERSTAG, FREITAG, SAMSTAG, SONNTAG
}
`,
    record: (name) => `/**
 * Record ${name} - beschreiben Sie hier den Record.
 *
 * @author (Ihr Name)
 * @version (eine Versionsnummer oder ein Datum)
 */
public record ${name}(int x, int y)
{
    /**
     * Ein Beispiel einer Methode - ersetzen Sie diesen Kommentar mit Ihrem eigenen
     */
    public int summe()
    {
        return x + y;
    }
}
`,
    unittest: (name) => `import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Die Test-Klasse ${name}.
 *
 * @author  (Ihr Name)
 * @version (eine Versionsnummer oder ein Datum)
 */
public class ${name}
{
    /**
     * Konstruktor für die Test-Klasse ${name}
     */
    public ${name}()
    {
    }

    /**
     * Setzt das Testgerüst für den Test.
     *
     * Wird vor jeder Testfall-Methode aufgerufen.
     */
    @BeforeEach
    public void setUp()
    {
    }

    /**
     * Gibt das Testgerüst wieder frei.
     *
     * Wird nach jeder Testfall-Methode aufgerufen.
     */
    @AfterEach
    public void tearDown()
    {
    }

    @Test
    public void testBeispiel()
    {
        assertEquals(4, 2 + 2);
    }
}
`,
    mainclass: (name) => `${head(name)}
public class ${name}
{
    /**
     * Einstiegspunkt des Programms.
     */
    public static void main(String[] args)
    {
        System.out.println("Hallo Welt!");
    }
}
`,
  };
})();
