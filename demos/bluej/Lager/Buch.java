/**
 * Ein Buch ist ein Artikel mit Autor und ISBN.
 */
public class Buch extends Artikel
{
    private String autor;
    private String isbn;

    public Buch(String titel, String autor, String isbn, double preis, int bestand)
    {
        super(titel, preis, bestand);
        this.autor = autor;
        this.isbn = isbn;
    }

    public String getAutor() { return autor; }
    public String getIsbn() { return isbn; }

    public String kategorie()
    {
        return "Buch";
    }
}
