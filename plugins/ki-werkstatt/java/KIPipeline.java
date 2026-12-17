import java.util.ArrayList;
import java.util.HashMap;
import java.util.Random;

/**
 * KIPipeline – die Bausteine der KI-Werkstatt als Java-Klasse.
 *
 * Jede Methode ist ein Baustein und wird sofort ausgeführt. Die Klasse Pipeline ruft sie
 * in der Reihenfolge der Pipeline auf. Die Ergebnisse sind dieselben wie in der KI-Werkstatt
 * (gleiche Zufallszahlen über java.util.Random, eigene exp-Funktion nach fdlibm).
 *
 * Erzeugt von der KI-Werkstatt (W9K Classes). Diese Klasse dürfen Sie lesen und ändern –
 * die Werkstatt rechnet aber immer mit ihren eingebauten Bausteinen.
 */
public class KIPipeline
{
    public static final String[] KLASSEN = {"positiv", "neutral", "negativ"};

    // Daten
    private ArrayList<String> texte = new ArrayList<String>();
    private ArrayList<String> labels = new ArrayList<String>();
    private ArrayList<String> teile = new ArrayList<String>();
    // nach dem Aufteilen
    private String[] trTexte, trLabels, teTexte, teLabels;
    private String[] klassen;
    // nach dem Tokenisieren
    private String[][] trTokens, teTokens;
    // nach Bag of Words
    private ArrayList<String> woerterbuch;
    private double[][] trX, teX;
    // Modell
    private String modell;
    private int verdeckt, durchlaeufe, k;
    private double lernrate;
    private long startwert;
    private String abstandArt;
    private Netz netz;
    // Vorhersagen
    private int[] teErwartet, teVorhergesagt;

    // ================================================================ 1 Daten
    /** Daten aus vier Arrays (Trainingsteil und Testteil, z. B. aus der Klasse Datensatz) */
    public void daten(String[] pTrTexte, String[] pTrLabels, String[] pTeTexte, String[] pTeLabels)
    {
        for (int i = 0; i < pTrTexte.length; i++) { texte.add(pTrTexte[i]); labels.add(pTrLabels[i]); teile.add("training"); }
        for (int i = 0; i < pTeTexte.length; i++) { texte.add(pTeTexte[i]); labels.add(pTeLabels[i]); teile.add("test"); }
        System.out.println("Daten: " + texte.size() + " Sätze");
    }

    /** Einen eigenen, von Hand zugeordneten Satz anhängen (pTeil: "training" oder "test") */
    public void annotieren(String pText, String pLabel, String pTeil)
    {
        texte.add(pText); labels.add(pLabel); teile.add(pTeil);
    }

    // ================================================================ 2 Teilen
    /** Aufteilen nach der Spalte „Teil“ */
    public void aufteilenNachTeil()
    {
        boolean[] test = new boolean[texte.size()];
        for (int i = 0; i < test.length; i++) test[i] = teile.get(i).equals("test");
        uebernimmAufteilung(test, true);
    }

    /** Zufällig aufteilen: je Klasse (geschichtet) oder alle gemeinsam mischen, die ersten round(n·anteil) sind Test */
    public void aufteilenZufaellig(double pAnteil, boolean pGeschichtet, long pStartwert)
    {
        Random r = new Random(pStartwert);
        ArrayList<ArrayList<Integer>> gruppen = new ArrayList<ArrayList<Integer>>();
        ArrayList<String> gruppenLabel = new ArrayList<String>();
        for (int i = 0; i < texte.size(); i++) {
            int g = 0;
            if (pGeschichtet) {
                g = gruppenLabel.indexOf(labels.get(i));
                if (g < 0) { g = gruppen.size(); gruppenLabel.add(labels.get(i)); gruppen.add(new ArrayList<Integer>()); }
            } else if (gruppen.size() == 0) gruppen.add(new ArrayList<Integer>());
            gruppen.get(g).add(i);
        }
        boolean[] test = new boolean[texte.size()];
        for (ArrayList<Integer> g : gruppen) {
            for (int i = g.size() - 1; i > 0; i--) { int j = r.nextInt(i + 1); Integer t = g.get(i); g.set(i, g.get(j)); g.set(j, t); }
            int n = (int) Math.floor(g.size() * pAnteil + 0.5);
            for (int i = 0; i < n; i++) test[g.get(i)] = true;
        }
        uebernimmAufteilung(test, false);
    }

    private void uebernimmAufteilung(boolean[] pTest, boolean pNurMarkierte)
    {
        ArrayList<Integer> tr = new ArrayList<Integer>(), te = new ArrayList<Integer>();
        for (int i = 0; i < pTest.length; i++) {
            if (pTest[i]) te.add(i);
            else if (!pNurMarkierte || teile.get(i).equals("training")) tr.add(i);
        }
        trTexte = new String[tr.size()]; trLabels = new String[tr.size()]; teTexte = new String[te.size()]; teLabels = new String[te.size()];
        for (int i = 0; i < tr.size(); i++) { trTexte[i] = texte.get(tr.get(i)); trLabels[i] = labels.get(tr.get(i)); }
        for (int i = 0; i < te.size(); i++) { teTexte[i] = texte.get(te.get(i)); teLabels[i] = labels.get(te.get(i)); }
        // Klassen: positiv, neutral, negativ – sonst in der Reihenfolge des ersten Auftretens im Training
        ArrayList<String> k = new ArrayList<String>();
        boolean alleBekannt = true;
        for (String l : trLabels) { if (!k.contains(l)) k.add(l); if (nummer(l, KLASSEN) < 0) alleBekannt = false; }
        klassen = alleBekannt ? KLASSEN : alsArray(k);
        System.out.println("Aufteilen: " + trTexte.length + " Trainings- und " + teTexte.length + " Testsätze");
    }

    // ================================================================ 3 Aufbereiten
    /** R1: Kleinbuchstaben; ein Wort ist eine Folge aus a–z, ä, ö, ü, ß */
    public void tokenisieren()
    {
        trTokens = new String[trTexte.length][]; teTokens = new String[teTexte.length][];
        for (int i = 0; i < trTexte.length; i++) trTokens[i] = tokenisiere(trTexte[i]);
        for (int i = 0; i < teTexte.length; i++) teTokens[i] = tokenisiere(teTexte[i]);
    }

    public static String[] tokenisiere(String pText)
    {
        String s = pText.toLowerCase();
        ArrayList<String> out = new ArrayList<String>();
        String wort = "";
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if ((c >= 'a' && c <= 'z') || c == 'ä' || c == 'ö' || c == 'ü' || c == 'ß') wort = wort + c;
            else { if (wort.length() > 0) out.add(wort); wort = ""; }
        }
        if (wort.length() > 0) out.add(wort);
        return alsArray(out);
    }

    /** Entfernt die Wörter der Liste (durch Leerzeichen, Komma oder Semikolon getrennt) */
    public void stoppwoerter(String pListe)
    {
        String[] liste = trenne(pListe.toLowerCase());
        for (int i = 0; i < trTokens.length; i++) trTokens[i] = ohne(trTokens[i], liste);
        for (int i = 0; i < teTokens.length; i++) teTokens[i] = ohne(teTokens[i], liste);
    }

    private static String[] trenne(String s)
    {
        ArrayList<String> out = new ArrayList<String>();
        String w = "";
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == ' ' || c == ',' || c == ';' || c == '\n' || c == '\t' || c == '\r') { if (w.length() > 0) out.add(w); w = ""; }
            else w = w + c;
        }
        if (w.length() > 0) out.add(w);
        return alsArray(out);
    }

    private static String[] ohne(String[] pTokens, String[] pListe)
    {
        ArrayList<String> out = new ArrayList<String>();
        for (String w : pTokens) if (nummer(w, pListe) < 0) out.add(w);
        return alsArray(out);
    }

    public static final String[] ENDUNGEN = {"ungen", "ung", "heit", "keit", "lich", "isch", "ern", "em", "en", "er", "es", "e", "s", "n"};

    /** Schneidet eine Endung ab, wenn mindestens 3 Buchstaben bleiben (Wörter bis 4 Buchstaben bleiben) */
    public void stemming()
    {
        for (String[] t : trTokens) for (int i = 0; i < t.length; i++) t[i] = stamm(t[i]);
        for (String[] t : teTokens) for (int i = 0; i < t.length; i++) t[i] = stamm(t[i]);
    }

    public static String stamm(String w)
    {
        if (w.length() <= 4) return w;
        for (String e : ENDUNGEN) if (w.endsWith(e) && w.length() - e.length() >= 3) return w.substring(0, w.length() - e.length());
        return w;
    }

    /** Wortpaare als zusätzliche Merkmale: „nicht lecker“ → nicht_lecker */
    public void bigramme(boolean pEinzelwoerterBehalten)
    {
        for (int i = 0; i < trTokens.length; i++) trTokens[i] = paare(trTokens[i], pEinzelwoerterBehalten);
        for (int i = 0; i < teTokens.length; i++) teTokens[i] = paare(teTokens[i], pEinzelwoerterBehalten);
    }

    private static String[] paare(String[] t, boolean einzeln)
    {
        ArrayList<String> out = new ArrayList<String>();
        if (einzeln) for (String w : t) out.add(w);
        for (int i = 0; i + 1 < t.length; i++) out.add(t[i] + "_" + t[i + 1]);
        return alsArray(out);
    }

    /** R2/R3: Wörterbuch nur aus den Trainingsdaten; pWerte "binaer" (0/1) oder "anzahl" (Häufigkeit) */
    public void bagOfWords(String pWerte)
    {
        woerterbuch = new ArrayList<String>();
        HashMap<String, Integer> index = new HashMap<String, Integer>();
        for (String[] t : trTokens) for (String w : t) if (!index.containsKey(w)) { index.put(w, woerterbuch.size()); woerterbuch.add(w); }
        trX = new double[trTokens.length][]; teX = new double[teTokens.length][];
        for (int i = 0; i < trTokens.length; i++) trX[i] = merkmale(trTokens[i], index, pWerte);
        for (int i = 0; i < teTokens.length; i++) teX[i] = merkmale(teTokens[i], index, pWerte);
        System.out.println("Bag of Words: Wörterbuch mit " + woerterbuch.size() + " Wörtern");
    }

    private double[] merkmale(String[] t, HashMap<String, Integer> index, String werte)
    {
        double[] v = new double[woerterbuch.size()];
        for (String w : t) if (index.containsKey(w)) { int i = index.get(w); v[i] = werte.equals("anzahl") ? v[i] + 1 : 1.0; }
        return v;
    }

    // ================================================================ 4 Modell
    /** Neuronales Netz mit einer verdeckten Schicht (Sigmoid), Startgewichte aus Random(pStartwert) */
    public void neuronalesNetz(int pVerdeckt, double pLernrate, int pDurchlaeufe, long pStartwert)
    {
        modell = "netz"; verdeckt = pVerdeckt; lernrate = pLernrate; durchlaeufe = pDurchlaeufe; startwert = pStartwert;
    }

    /** k-nächste Nachbarn; pAbstand "euklid" oder "kosinus" */
    public void knn(int pK, String pAbstand)
    {
        modell = "knn"; k = pK; abstandArt = pAbstand;
    }

    // ================================================================ 5 Training
    public void trainieren()
    {
        if (modell.equals("knn")) { System.out.println("Trainieren: k-nächste Nachbarn speichert " + trX.length + " Trainingssätze, k = " + k); return; }
        netz = new Netz(woerterbuch.size(), verdeckt, klassen.length, startwert);
        double mittel = 0;
        for (int d = 0; d < durchlaeufe; d++) {
            double summe = 0;
            for (int i = 0; i < trX.length; i++) summe = summe + netz.trainiereSchritt(trX[i], zielVektor(trLabels[i]), lernrate);
            mittel = summe / trX.length;
        }
        System.out.println("Trainieren: " + (verdeckt * woerterbuch.size() + verdeckt + klassen.length * verdeckt + klassen.length)
            + " Gewichte und Bias, Fehler im letzten Durchlauf " + komma(mittel, 6));
    }

    private double[] zielVektor(String pLabel)
    {
        double[] z = new double[klassen.length];
        int n = nummer(pLabel, klassen);
        if (n >= 0) z[n] = 1.0;
        return z;
    }

    // ================================================================ 6 Test
    public void testen()
    {
        testen(true);
    }

    /** Klassifiziert die Testsätze (R6: Argmax, bei Gleichstand die kleinere Klassennummer) */
    public void testen(boolean pTrainingZumVergleich)
    {
        teErwartet = new int[teX.length]; teVorhergesagt = new int[teX.length];
        int richtig = 0;
        for (int i = 0; i < teX.length; i++) {
            teErwartet[i] = nummer(teLabels[i], klassen); teVorhergesagt[i] = klasse(teX[i]);
            if (teErwartet[i] == teVorhergesagt[i]) richtig++;
        }
        String s = "Testen: " + richtig + " von " + teX.length + " richtig (" + prozent((double) richtig / teX.length) + ")";
        if (pTrainingZumVergleich) {
            int trRichtig = 0;
            // k-nächste Nachbarn: jedes Trainingsbeispiel ohne sich selbst (sonst ist es immer sein eigener nächster Nachbar)
            boolean ohneSelbst = modell.equals("knn") && trX.length > 1;
            for (int i = 0; i < trX.length; i++) {
                int kl = ohneSelbst ? knnKlasse(trX[i], i) : klasse(trX[i]);
                if (kl == nummer(trLabels[i], klassen)) trRichtig++;
            }
            s = s + " · Training " + trRichtig + " von " + trX.length;
        }
        System.out.println(s);
        for (int i = 0; i < teX.length; i++)
            if (teErwartet[i] != teVorhergesagt[i])
                System.out.println("  falsch: „" + teTexte[i] + "“ erwartet " + name(teErwartet[i]) + ", vorhergesagt " + klassen[teVorhergesagt[i]]);
    }

    private String name(int n) { return n >= 0 ? klassen[n] : "?"; }

    private int klasse(double[] x)
    {
        if (modell.equals("knn")) return knnKlasse(x, -1);
        return gibKlasse(netz.vorwaerts(x));
    }

    public static int gibKlasse(double[] a)
    {
        int m = 0;
        for (int i = 1; i < a.length; i++) if (a[i] > a[m]) m = i;
        return m;
    }

    /** pOhne: Nummer eines Trainingssatzes, der nicht mitzählt (-1 = keiner) */
    private int knnKlasse(double[] x, int pOhne)
    {
        int n = 0;
        double[] d = new double[trX.length];
        int[] reihe = new int[trX.length];
        for (int i = 0; i < trX.length; i++) if (i != pOhne) { d[i] = abstand(trX[i], x); reihe[n] = i; n++; }
        // nach Abstand sortieren, bei gleichem Abstand kleinere Nummer zuerst (Einfügesortieren)
        for (int i = 1; i < n; i++) {
            int v = reihe[i], j = i - 1;
            while (j >= 0 && (d[reihe[j]] > d[v] || (d[reihe[j]] == d[v] && reihe[j] > v))) { reihe[j + 1] = reihe[j]; j--; }
            reihe[j + 1] = v;
        }
        int m = Math.min(k, n);
        int[] stimmen = new int[klassen.length];
        for (int i = 0; i < m; i++) stimmen[nummer(trLabels[reihe[i]], klassen)]++;
        int max = 0;
        for (int s : stimmen) if (s > max) max = s;
        for (int i = 0; i < m; i++) { int kl = nummer(trLabels[reihe[i]], klassen); if (stimmen[kl] == max) return kl; }
        return 0;
    }

    private double abstand(double[] a, double[] b)
    {
        if (abstandArt.equals("kosinus")) {
            double s = 0, na = 0, nb = 0;
            for (int i = 0; i < a.length; i++) { s += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
            return na != 0 && nb != 0 ? 1 - s / Math.sqrt(na * nb) : 1;
        }
        double s = 0;
        for (int i = 0; i < a.length; i++) { double d = a[i] - b[i]; s += d * d; }
        return Math.sqrt(s);
    }

    // ================================================================ 7 Qualität
    /** Konfusionsmatrix (Zeile = erwartet, Spalte = vorhergesagt), Genauigkeit, Präzision, Spezifität, Sensitivität */
    public void bewerten()
    {
        int n = klassen.length;
        int[][] m = new int[n][n];
        int gesamt = 0, richtig = 0;
        for (int i = 0; i < teErwartet.length; i++) if (teErwartet[i] >= 0) { m[teErwartet[i]][teVorhergesagt[i]]++; gesamt++; if (teErwartet[i] == teVorhergesagt[i]) richtig++; }
        System.out.println("Bewerten: Konfusionsmatrix (Zeile = erwartet, Spalte = vorhergesagt)");
        for (int e = 0; e < n; e++) {
            String z = "  " + klassen[e] + ":";
            for (int v = 0; v < n; v++) z = z + " " + m[e][v];
            System.out.println(z);
        }
        System.out.println("  Genauigkeit " + prozent(gesamt == 0 ? 0 : (double) richtig / gesamt));
        for (int c = 0; c < n; c++) {
            int spalte = 0, zeile = 0, andere = 0, tn = 0;
            for (int e = 0; e < n; e++) { spalte += m[e][c]; zeile += m[c][e]; }
            for (int e = 0; e < n; e++) if (e != c) for (int v = 0; v < n; v++) { andere += m[e][v]; if (v != c) tn += m[e][v]; }
            System.out.println("  " + klassen[c] + ": Präzision " + prozent(spalte == 0 ? 0 : (double) m[c][c] / spalte)
                + ", Spezifität " + prozent(andere == 0 ? 0 : (double) tn / andere) + ", Sensitivität " + prozent(zeile == 0 ? 0 : (double) m[c][c] / zeile));
        }
    }

    // ================================================================ Hilfen
    private static String[] alsArray(ArrayList<String> pListe)
    {
        String[] a = new String[pListe.size()];
        for (int i = 0; i < a.length; i++) a[i] = pListe.get(i);
        return a;
    }

    private static int nummer(String s, String[] a)
    {
        for (int i = 0; i < a.length; i++) if (a[i].equals(s)) return i;
        return -1;
    }

    /** 0.7666… → "76,7 %" (ohne String.format, damit W9K Classes und Java gleich ausgeben) */
    private static String prozent(double x)
    {
        return komma(x * 100, 1) + " %";
    }

    private static String komma(double x, int stellen)
    {
        long f = 1;
        for (int i = 0; i < stellen; i++) f = f * 10;
        long r = Math.round(x * f);
        String nach = "" + (r % f);
        while (nach.length() < stellen) nach = "0" + nach;
        return (r / f) + "," + nach;
    }

    // ================================================================ Netz (wie in der KI-Werkstatt)
    private static class Netz
    {
        private double[][] w1, w2;
        private double[] b1, b2, verdeckt;

        Netz(int nEin, int nVerdeckt, int nAus, long startwert)
        {
            Random r = new Random(startwert);
            w1 = new double[nVerdeckt][nEin]; b1 = new double[nVerdeckt]; w2 = new double[nAus][nVerdeckt]; b2 = new double[nAus];
            for (int j = 0; j < nVerdeckt; j++) for (int i = 0; i < nEin; i++) w1[j][i] = r.nextDouble() - 0.5;
            for (int j = 0; j < nVerdeckt; j++) b1[j] = r.nextDouble() - 0.5;
            for (int k = 0; k < nAus; k++) for (int j = 0; j < nVerdeckt; j++) w2[k][j] = r.nextDouble() - 0.5;
            for (int k = 0; k < nAus; k++) b2[k] = r.nextDouble() - 0.5;
        }

        static double neuron(double[] e, double[] g, double b)
        {
            double z = b;
            for (int i = 0; i < e.length; i++) z = z + e[i] * g[i];
            return 1.0 / (1.0 + KIPipeline.exp(-z));
        }

        double[] vorwaerts(double[] e)
        {
            verdeckt = new double[w1.length];
            for (int j = 0; j < w1.length; j++) verdeckt[j] = neuron(e, w1[j], b1[j]);
            double[] a = new double[w2.length];
            for (int k = 0; k < w2.length; k++) a[k] = neuron(verdeckt, w2[k], b2[k]);
            return a;
        }

        double trainiereSchritt(double[] e, double[] ziel, double lr)
        {
            double[] aus = vorwaerts(e), v = verdeckt;
            double fehler = 0;
            double[] dA = new double[aus.length];
            for (int k = 0; k < aus.length; k++) { fehler = fehler + (aus[k] - ziel[k]) * (aus[k] - ziel[k]); dA[k] = (aus[k] - ziel[k]) * aus[k] * (1 - aus[k]); }
            double[] dV = new double[v.length];
            for (int j = 0; j < v.length; j++) { double s = 0; for (int k = 0; k < aus.length; k++) s = s + dA[k] * w2[k][j]; dV[j] = s * v[j] * (1 - v[j]); }
            for (int k = 0; k < aus.length; k++) { for (int j = 0; j < v.length; j++) w2[k][j] = w2[k][j] - lr * dA[k] * v[j]; b2[k] = b2[k] - lr * dA[k]; }
            for (int j = 0; j < v.length; j++) {
                for (int i = 0; i < e.length; i++) if (e[i] != 0) w1[j][i] = w1[j][i] - lr * dV[j] * e[i];
                b1[j] = b1[j] - lr * dV[j];
            }
            return fehler / aus.length;
        }
    }

    // ================================================================ exp nach fdlibm (wie StrictMath.exp – in jedem Browser und jeder JVM gleich)
    private static final double LN2_HI = 0.6931471803691238, LN2_LO = 1.9082149292705877e-10, INVLN2 = 1.4426950408889634;
    private static final double P1 = 0.16666666666666602, P2 = -0.0027777777777015593, P3 = 6.613756321437934e-05,
        P4 = -1.6533902205465252e-06, P5 = 4.1381367970572385e-08;
    private static final double O_THRESHOLD = 709.782712893384, U_THRESHOLD = -745.1332191019411, HUGE = 1.0e300, TWOM1000 = 9.332636185032189e-302;

    public static double exp(double x)
    {
        double hi = 0, lo = 0;
        int k = 0;
        int xsb = x < 0 ? 1 : 0;
        double ax = Math.abs(x);
        if (ax >= 709.7822265625) {
            if (x > O_THRESHOLD) return HUGE * HUGE;
            if (x < U_THRESHOLD) return TWOM1000 * TWOM1000;
        }
        if (ax >= 0.3465735912322998) {
            if (ax < 1.0397205352783203) { hi = xsb == 0 ? x - LN2_HI : x + LN2_HI; lo = xsb == 0 ? LN2_LO : -LN2_LO; k = 1 - xsb - xsb; }
            else { k = (int) (INVLN2 * x + (xsb == 0 ? 0.5 : -0.5)); double t = k; hi = x - t * LN2_HI; lo = t * LN2_LO; }
            x = hi - lo;
        } else if (ax < 3.725290298461914e-09) {
            if (HUGE + x > 1.0) return 1.0 + x;
        }
        double t = x * x;
        double c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
        if (k == 0) return 1.0 - ((x * c) / (c - 2.0) - x);
        double y = 1.0 - ((lo - (x * c) / (2.0 - c)) - hi);
        if (k > 1000) return y * zweiHoch(k - 1) * 2.0;   // 2^1024 selbst wäre schon unendlich
        if (k >= -1021) return y * zweiHoch(k);
        return y * zweiHoch(k + 1000) * TWOM1000;
    }

    private static double zweiHoch(int k)
    {
        double s = 1.0;
        for (int i = 0; i < k; i++) s = s * 2.0;
        for (int i = 0; i > k; i--) s = s * 0.5;
        return s;
    }
}
