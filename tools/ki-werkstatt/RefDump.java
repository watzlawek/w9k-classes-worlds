public class RefDump {
    static String hx(double d) { return Long.toHexString(Double.doubleToRawLongBits(d)); }
    public static void main(String[] a) {
        int verdeckt = Integer.parseInt(a[0]); int durch = Integer.parseInt(a[1]); double lr = Double.parseDouble(a[2]); long seed = Long.parseLong(a[3]);
        Klassifikator bot = new Klassifikator(verdeckt, seed);
        double f = bot.trainiere(Datensatz.gibTrainingsTexte(), Datensatz.gibTrainingsLabels(), durch, lr);
        StringBuilder sb = new StringBuilder();
        sb.append("{\"woerter\":" + bot.gibWoerterbuch().gibGroesse() + ",\"fehler\":\"" + hx(f) + "\",\"test\":[");
        String[] t = Datensatz.gibTestTexte();
        for (int i = 0; i < t.length; i++) { double[] o = bot.gibAusgabe(t[i]); sb.append((i>0?",":"") + "[\"" + hx(o[0]) + "\",\"" + hx(o[1]) + "\",\"" + hx(o[2]) + "\"]"); }
        sb.append("]}");
        System.out.println(sb);
    }
}
