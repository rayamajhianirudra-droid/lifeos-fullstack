package lifeos_backend.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Turns a chat message into "what did the person eat", safely.
 *
 * Gemini is only asked WHAT was eaten, how much and which meal. It never supplies nutrition
 * numbers; those come from the USDA / Open Food Facts databases. Its answer is parsed here with a
 * strict line format (no JSON library needed), every field is cleaned and capped, and anything
 * unexpected is dropped. The cleaned name is used only as a database search term.
 */
public final class FoodMessageParser {

    private FoodMessageParser() {}

    public static final int MAX_ITEMS = 5;
    static final int MAX_MESSAGE_CHARS = 400;
    static final double MAX_QUANTITY = 50;

    public record Mention(String query, double quantity, String unit, String meal) {}

    public record Parsed(boolean log, List<Mention> items) {
        static Parsed none() { return new Parsed(false, List.of()); }
    }

    private static final Pattern EATING_WORDS = Pattern.compile(
            "\\b(ate|eaten|eating|had|drank|drunk|drinking|snacked|having|log|logged|add|added|just had|for breakfast|for lunch|for dinner)\\b");

    /** Cheap gate so normal chat never pays for an extra Gemini call. */
    public static boolean looksLikeFoodLog(String message) {
        if (message == null) return false;
        String m = message.trim().toLowerCase(Locale.ROOT);
        if (m.isEmpty() || m.length() > MAX_MESSAGE_CHARS) return false;
        return EATING_WORDS.matcher(m).find();
    }

    static final Set<String> UNITS = Set.of(
            "serving", "piece", "slice", "g", "oz", "lb", "ml", "cup", "tbsp", "tsp");
    static final Set<String> MEALS = Set.of("breakfast", "lunch", "dinner", "snack");

    private static final Pattern BAD_NAME_CHARS = Pattern.compile("[^\\p{L}\\p{N} '&.,()%-]");

    /** Parses the model's line format. Never throws; returns "no log" for anything unusable. */
    public static Parsed parse(String modelText) {
        if (modelText == null || modelText.isBlank()) return Parsed.none();
        boolean log = false;
        List<Mention> items = new ArrayList<>();
        for (String rawLine : modelText.split("\\R")) {
            String line = rawLine.replace("`", "").trim();
            if (line.isEmpty()) continue;
            String lower = line.toLowerCase(Locale.ROOT);
            if (lower.startsWith("log=")) {
                log = lower.substring(4).trim().startsWith("yes");
            } else if (lower.startsWith("item|") && items.size() < MAX_ITEMS) {
                Mention m = parseItem(line);
                if (m != null) items.add(m);
            }
        }
        if (!log || items.isEmpty()) return Parsed.none();
        return new Parsed(true, List.copyOf(items));
    }

    private static Mention parseItem(String line) {
        String[] f = line.split("\\|", -1);
        if (f.length < 2) return null;
        String name = cleanName(f[1]);
        if (name == null) return null;
        double qty = 1;
        if (f.length > 2) {
            try {
                qty = Double.parseDouble(f[2].trim());
            } catch (NumberFormatException e) {
                qty = 1;
            }
        }
        if (!Double.isFinite(qty) || qty <= 0) qty = 1;
        if (qty > MAX_QUANTITY) qty = MAX_QUANTITY;
        String unit = f.length > 3 ? f[3].trim().toLowerCase(Locale.ROOT) : "serving";
        if (!UNITS.contains(unit)) unit = "serving";
        String meal = f.length > 4 ? f[4].trim().toLowerCase(Locale.ROOT) : "";
        if (!MEALS.contains(meal)) meal = null;
        return new Mention(name, qty, unit, meal);
    }

    /** Letters, digits and a few punctuation marks only; 2 to 80 characters. */
    static String cleanName(String raw) {
        if (raw == null) return null;
        String n = BAD_NAME_CHARS.matcher(raw).replaceAll(" ").replaceAll("\\s+", " ").trim();
        if (n.length() > 80) n = n.substring(0, 80).trim();
        return n.length() < 2 ? null : n;
    }
}
