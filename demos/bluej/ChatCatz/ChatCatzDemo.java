/**
 * Startet einen ChatCatz-Server und zwei Chatfenster - so laesst sich ein Chat
 * zwischen zwei Personen auf einem Rechner ausprobieren.
 *
 * Start: Rechtsklick auf ChatCatzDemo -> void main(String[] args)
 * Benutzer: Klaus (Passwort 1234) und Ada (Passwort 5678).
 *
 * @author WK
 * @version 2026-10-10
 */
public class ChatCatzDemo
{
    public static final int PORT = 8080;

    public static void main(String[] args)
    {
        ChatCatzServer server = new ChatCatzServer(PORT);
        server.registriereBenutzer("Klaus", "1234");
        server.registriereBenutzer("Ada", "5678");

        new ChatFenster("localhost", PORT, "Klaus", 20, 20);
        new ChatFenster("localhost", PORT, "Ada", 600, 60);
    }
}
